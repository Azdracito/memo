/**
 * Contrats entre les couches : les routes HTTP dépendent de ces interfaces,
 * jamais de SQLite ou d'openid-client directement.
 */
import type { Note } from "./domain/note";

export interface NoteRepository {
  list(): Note[];
  /** Enregistre la note, sauf si une version plus récente existe déjà. */
  save(note: Note): void;
  delete(id: string): void;
}

export interface Session {
  name: string;
  email: string;
  idToken?: string;
  expiresAt: number;
}

export interface SessionStore {
  /** Crée une session et renvoie le jeton opaque à placer dans le cookie. */
  create(session: Session): string;
  find(token: string): Session | null;
  delete(token: string): void;
  purgeExpired(): void;
}

export interface Identity {
  name: string;
  email: string;
  idToken?: string;
}

export interface LoginRequest {
  url: URL;
  state: string;
  verifier: string;
}

export interface IdentityProvider {
  startLogin(): Promise<LoginRequest>;
  finishLogin(callbackUrl: URL, state: string, verifier: string): Promise<Identity>;
  logoutUrl(idToken?: string): Promise<URL | null>;
}
