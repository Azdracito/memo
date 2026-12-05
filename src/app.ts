import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { Config } from "./config";
import { apiRoutes } from "./http/apiRoutes";
import { authRoutes } from "./http/authRoutes";
import type { AppEnv } from "./http/types";
import type { IdentityProvider, NoteRepository, SessionStore } from "./ports";

export interface AppDeps {
  config: Config;
  sessions: SessionStore;
  idp: IdentityProvider;
  notes: NoteRepository;
  publicDir?: string;
}

/** Assemble l'application HTTP à partir de ses dépendances (aucune n'est créée ici). */
export function createApp({ config, sessions, idp, notes, publicDir = "./dist" }: AppDeps) {
  const app = new Hono<AppEnv>();

  // /healthz lisible depuis un autre site (témoin "En ligne" d'un portail) : déclaré avant secureHeaders
  // pour passer après lui au retour, et remplacer son Cross-Origin-Resource-Policy: same-origin.
  app.use("/healthz", async (c, next) => {
    await next();
    c.res.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  });
  app.use(
    "*",
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        // Les couleurs des notes passent par des attributs style="--c:…".
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        manifestSrc: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    }),
  );
  // Refuse les écritures venant d'un autre site.
  app.use("*", csrf({ origin: config.publicUrl.origin }));

  app.get("/healthz", (c) => c.text("ok"));
  app.route("/auth", authRoutes(config, idp, sessions));
  app.route("/api", apiRoutes(sessions, notes));
  app.use(
    "*",
    serveStatic({
      root: publicDir,
      onFound: (path, c) => {
        // Les fichiers de dist/assets portent une empreinte dans leur nom : ils ne changent jamais.
        let cache = "public, max-age=86400";
        if (path.includes("/assets/")) cache = "public, max-age=31536000, immutable";
        else if (/\.(html|js|css|webmanifest)$/.test(path)) cache = "no-cache";
        c.header("Cache-Control", cache);
      },
    }),
  );

  app.notFound((c) => c.text("Introuvable", 404));
  app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.json({ error: "erreur interne" }, 500);
  });

  return app;
}
