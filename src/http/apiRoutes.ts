import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { parseNote, ValidationError } from "../domain/note";
import type { NoteRepository, SessionStore } from "../ports";
import { type AppEnv, SESSION_COOKIE } from "./types";

export function apiRoutes(sessions: SessionStore, notes: NoteRepository) {
  const app = new Hono<AppEnv>();

  app.use(
    "*",
    createMiddleware<AppEnv>(async (c, next) => {
      const token = getCookie(c, SESSION_COOKIE);
      const session = token ? sessions.find(token) : null;
      if (!session) return c.json({ error: "unauthenticated" }, 401);
      c.set("session", session);
      await next();
    }),
  );

  app.get("/me", (c) => {
    const { name, email } = c.get("session");
    return c.json({ name, email });
  });

  app.get("/notes", (c) => c.json(notes.list()));

  app.put("/notes/:id", bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
    try {
      const current = notes.save(parseNote(c.req.param("id"), await c.req.json().catch(() => null)));
      // Modifiée sur un autre appareil depuis : on renvoie la version enregistrée, l'interface choisit.
      if (current) return c.json(current, 409);
      return c.body(null, 204);
    } catch (error) {
      if (error instanceof ValidationError) return c.json({ error: error.message }, 400);
      throw error;
    }
  });

  app.delete("/notes/:id", (c) => {
    notes.delete(c.req.param("id"));
    return c.body(null, 204);
  });

  return app;
}
