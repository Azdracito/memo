import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

/** Migrations ordonnées : on n'en modifie jamais une, on en ajoute à la fin. */
const MIGRATIONS = [
  `CREATE TABLE notes (
     id      TEXT PRIMARY KEY,
     data    TEXT NOT NULL,
     updated INTEGER NOT NULL
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     name       TEXT NOT NULL,
     email      TEXT NOT NULL,
     id_token   TEXT,
     expires_at INTEGER NOT NULL
   );`,
];

export function openDatabase(dataDir: string | ":memory:"): Database {
  let path = ":memory:";
  if (dataDir !== ":memory:") {
    mkdirSync(dataDir, { recursive: true });
    path = join(dataDir, "notes.sqlite");
  }
  const db = new Database(path, { create: true, strict: true });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  const { user_version } = db.query("PRAGMA user_version").get() as { user_version: number };
  MIGRATIONS.slice(user_version).forEach((sql, i) => {
    db.transaction(() => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${user_version + i + 1}`);
    })();
  });
  return db;
}
