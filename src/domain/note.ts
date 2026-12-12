/**
 * Une note est stockée telle que l'interface l'envoie (JSON) : le serveur ne
 * vérifie que l'identifiant, la date de modification et la taille.
 */
export interface Note {
  id: string;
  data: Record<string, unknown>;
  /** Horodatage (ms) de la dernière modification, donné par l'appareil. */
  updated: number;
}

/**
 * Enregistrement demandé par un appareil. `base` : la version (`updated`) sur laquelle il a travaillé,
 * 0 pour une note qu'il croit nouvelle. Sans `base` (ancienne interface), la plus récente l'emporte.
 */
export interface NoteWrite extends Note {
  base?: number;
}

export class ValidationError extends Error {}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function parseNote(id: string, body: unknown): NoteWrite {
  if (!ID.test(id)) throw new ValidationError("id invalide");
  if (!body || typeof body !== "object") throw new ValidationError("corps invalide");
  const { data, updated, base } = body as Record<string, unknown>;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ValidationError("data doit être un objet");
  if (!isTime(updated)) throw new ValidationError("updated invalide");
  if (base !== undefined && !isTime(base)) throw new ValidationError("base invalide");
  const note: NoteWrite = { id, data: data as Record<string, unknown>, updated };
  if (base !== undefined) note.base = base;
  return note;
}
