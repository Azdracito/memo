/**
 * Contrats entre les couches : les routes HTTP dépendent de ces interfaces,
 * jamais de SQLite ou d'openid-client directement.
 */
import type { Note, NoteWrite } from "./domain/note";

export interface NoteRepository {
  list(): Note[];
  /**
   * Enregistre la note. Si elle a été modifiée depuis la version `base` de l'appareil, rien n'est écrit
   * et la version enregistrée est renvoyée (conflit). Sinon renvoie null.
   */
  save(note: NoteWrite): Note | null;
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
