/**
 * Parcours complet avec un vrai fournisseur OpenID (simulé) :
 * connexion → création, lecture, modification, suppression → déconnexion.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { OAuth2Server } from "oauth2-mock-server";
import { createApp } from "../src/app";
import { loadConfig } from "../src/config";
import { OidcProvider } from "../src/infra/oidcProvider";
import { openDatabase } from "../src/infra/sqlite";
import { SqliteNoteRepository } from "../src/infra/sqliteNoteRepository";
import { SqliteSessionStore } from "../src/infra/sqliteSessionStore";

const PUBLIC = "http://memo.test";
let issuer: OAuth2Server;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  issuer = new OAuth2Server();
  await issuer.issuer.keys.generate("RS256");
  await issuer.start(0, "127.0.0.1");
  issuer.service.on("beforeTokenSigning", (token) => {
    token.payload.sub = "alice";
    token.payload.email = "alice@example.com";
    token.payload.name = "Alice";
  });
  const config = loadConfig({
    PUBLIC_URL: PUBLIC,
    OIDC_ISSUER: issuer.issuer.url!,
    OIDC_CLIENT_ID: "memo",
    OIDC_CLIENT_SECRET: "secret",
    ALLOWED_EMAILS: "alice@example.com",
  });
  const db = openDatabase(":memory:");
  app = createApp({
    config,
    sessions: new SqliteSessionStore(db),
    idp: new OidcProvider(config),
    notes: new SqliteNoteRepository(db),
    publicDir: "./dist",
  });
});
afterAll(() => issuer.stop());

const req = (path: string, init: RequestInit = {}) => app.request(new URL(path, PUBLIC).href, init);
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

async function login(): Promise<string> {
  const start = await req("/auth/login");
  expect(start.status).toBe(302);
  const loginCookie = cookieOf(start);
  // Le fournisseur simulé renvoie directement vers la redirect_uri avec un code.
  const atIdp = await fetch(start.headers.get("location")!, { redirect: "manual" });
  const back = new URL(atIdp.headers.get("location")!);
  expect(back.origin + back.pathname).toBe(`${PUBLIC}/auth/callback`);
  const done = await req(back.pathname + back.search, { headers: { cookie: loginCookie } });
  expect(done.status).toBe(302);
  const session = cookieOf(done).split("; ").find((c) => c.startsWith("memo_session="));
  expect(session).toBeTruthy();
  return session!;
}

const json = { "content-type": "application/json", origin: PUBLIC };

test("l'API refuse les requêtes sans session", async () => {
  expect((await req("/api/me")).status).toBe(401);
});

test("connexion OIDC puis notes retrouvées depuis un autre appareil", async () => {
  const phone = await login();
  const pc = await login();

  expect(await (await req("/api/me", { headers: { cookie: phone } })).json()).toEqual({
    name: "Alice",
    email: "alice@example.com",
  });

  const put = (cookie: string, title: string, updated: number) =>
    req("/api/notes/abc", { method: "PUT", headers: { ...json, cookie }, body: JSON.stringify({ data: { title }, updated }) });

  expect((await put(phone, "Courses", 10)).status).toBe(204);
  expect((await put(pc, "Vieille version", 5)).status).toBe(204); // ignorée : plus ancienne

  const list = await (await req("/api/notes", { headers: { cookie: pc } })).json();
  expect(list).toEqual([{ id: "abc", data: { title: "Courses" }, updated: 10 }]);

  const del = await req("/api/notes/abc", { method: "DELETE", headers: { origin: PUBLIC, cookie: pc } });
  expect(del.status).toBe(204);
  expect(await (await req("/api/notes", { headers: { cookie: phone } })).json()).toEqual([]);
});

test("un appareil en retard reçoit un conflit au lieu d'écraser", async () => {
  const phone = await login();
  const pc = await login();
  const put = (cookie: string, title: string, updated: number, base: number) =>
    req("/api/notes/sync", { method: "PUT", headers: { ...json, cookie }, body: JSON.stringify({ data: { title }, updated, base }) });

  expect((await put(phone, "10h30", 1030, 0)).status).toBe(204);
  expect((await put(pc, "10h35", 1035, 1030)).status).toBe(204);
  const res = await put(phone, "11h", 1100, 1030);
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ id: "sync", data: { title: "10h35" }, updated: 1035 });
});

test("une note invalide est refusée", async () => {
  const s = await login();
  const res = await req("/api/notes/abc", { method: "PUT", headers: { ...json, cookie: s }, body: '{"data":"x","updated":1}' });
  expect(res.status).toBe(400);
});

test("une requête d'écriture venant d'un autre site est refusée", async () => {
  const s = await login();
  const res = await req("/api/notes/abc", {
    method: "PUT",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example", cookie: s },
    body: "x=1",
  });
  expect(res.status).toBe(403);
});

test("la déconnexion invalide la session", async () => {
  const s = await login();
  const out = await req("/auth/logout", { method: "POST", headers: { origin: PUBLIC, cookie: s } });
  expect(out.status).toBe(200);
  expect((await req("/api/me", { headers: { cookie: s } })).status).toBe(401);
});

test("l'interface est servie avec une politique de sécurité", async () => {
  const res = await req("/");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
  expect(await res.text()).toContain('<div id="app">');
});

test("/healthz peut être interrogé depuis un autre site (portail)", async () => {
  const res = await req("/healthz");
  expect(res.status).toBe(200);
  expect(res.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
  expect((await req("/")).headers.get("cross-origin-resource-policy")).toBe("same-origin");
});
