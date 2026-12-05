import type { Database } from "bun:sqlite";
import type { Session, SessionStore } from "../ports";

/** Seule l'empreinte du jeton est stockée : une copie de la base ne donne pas de session valide. */
const hash = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");

interface Row {
  name: string;
  email: string;
  id_token: string | null;
  expires_at: number;
}

export class SqliteSessionStore implements SessionStore {
  constructor(
    private readonly db: Database,
    private readonly now: () => number = Date.now,
  ) {}

  create(session: Session): string {
    const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    this.db
      .query("INSERT INTO sessions (token_hash, name, email, id_token, expires_at) VALUES (?, ?, ?, ?, ?)")
      .run(hash(token), session.name, session.email, session.idToken ?? null, session.expiresAt);
    return token;
  }

  find(token: string): Session | null {
    const row = this.db
      .query<Row, [string, number]>(
        "SELECT name, email, id_token, expires_at FROM sessions WHERE token_hash = ? AND expires_at > ?",
      )
      .get(hash(token), this.now());
    return row
      ? { name: row.name, email: row.email, idToken: row.id_token ?? undefined, expiresAt: row.expires_at }
      : null;
  }

  delete(token: string): void {
    this.db.query("DELETE FROM sessions WHERE token_hash = ?").run(hash(token));
  }

  purgeExpired(): void {
    this.db.query("DELETE FROM sessions WHERE expires_at <= ?").run(this.now());
  }
}
