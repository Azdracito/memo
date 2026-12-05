/** Point d'entrée : le seul endroit qui choisit les implémentations concrètes. */
import { createApp } from "./app";
import { loadConfig } from "./config";
import { OidcProvider } from "./infra/oidcProvider";
import { openDatabase } from "./infra/sqlite";
import { SqliteNoteRepository } from "./infra/sqliteNoteRepository";
import { SqliteSessionStore } from "./infra/sqliteSessionStore";

const config = loadConfig();
const db = openDatabase(config.dataDir);
const sessions = new SqliteSessionStore(db);
const app = createApp({ config, sessions, idp: new OidcProvider(config), notes: new SqliteNoteRepository(db) });

sessions.purgeExpired();
setInterval(() => sessions.purgeExpired(), 3600_000);

const server = Bun.serve({ port: config.port, fetch: app.fetch });
console.log(`Memo écoute sur le port ${server.port} — ${config.publicUrl.href}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.stop();
    db.close();
    process.exit(0);
  });
}
