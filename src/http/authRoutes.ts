import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Config } from "../config";
import type { IdentityProvider, SessionStore } from "../ports";
import { type AppEnv, LOGIN_COOKIE, SESSION_COOKIE } from "./types";

export function authRoutes(config: Config, idp: IdentityProvider, sessions: SessionStore) {
  const cookie = { httpOnly: true, secure: config.secureCookies, sameSite: "Lax" as const, path: "/" };
  const app = new Hono<AppEnv>();

  app.get("/login", async (c) => {
    let login;
    try {
      login = await idp.startLogin();
    } catch (error) {
      console.error("Fournisseur OpenID injoignable :", (error as Error).message);
      return c.text("Le fournisseur d'identité est injoignable. Vérifiez OIDC_ISSUER.", 502);
    }
    const { url, state, verifier } = login;
    setCookie(c, LOGIN_COOKIE, `${state}.${verifier}`, { ...cookie, path: "/auth", maxAge: 600 });
    return c.redirect(url.href);
  });

  app.get("/callback", async (c) => {
    const [state, verifier] = (getCookie(c, LOGIN_COOKIE) ?? "").split(".");
    deleteCookie(c, LOGIN_COOKIE, { ...cookie, path: "/auth" });
    if (!state || !verifier) return c.redirect("/auth/login");

    // L'URL vue par le fournisseur est l'URL publique (derrière un reverse proxy).
    const incoming = new URL(c.req.url);
    const callbackUrl = new URL(incoming.pathname + incoming.search, config.publicUrl);
    let identity;
    try {
      identity = await idp.finishLogin(callbackUrl, state, verifier);
    } catch (error) {
      console.warn("Échec de connexion OIDC :", (error as Error).message);
      return c.text("La connexion a échoué. Réessayez depuis la page d'accueil.", 401);
    }

    // Application mono-utilisateur : seul le ou les comptes listés peuvent entrer.
    if (!config.allowedEmails.has(identity.email.toLowerCase())) {
      return c.text("Ce compte n'est pas autorisé sur ce serveur.", 403);
    }

    const expiresAt = Date.now() + config.sessionTtlMs;
    const token = sessions.create({
      name: identity.name,
      email: identity.email,
      idToken: identity.idToken,
      expiresAt,
    });
    setCookie(c, SESSION_COOKIE, token, { ...cookie, expires: new Date(expiresAt) });
    return c.redirect("/");
  });

  app.post("/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    const session = token ? sessions.find(token) : null;
    if (token) sessions.delete(token);
    deleteCookie(c, SESSION_COOKIE, cookie);
    const url = await idp.logoutUrl(session?.idToken).catch(() => null);
    return c.json({ redirect: url?.href ?? "/" });
  });

  return app;
}
