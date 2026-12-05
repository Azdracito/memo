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

export class ValidationError extends Error {}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function parseNote(id: string, body: unknown): Note {
  if (!ID.test(id)) throw new ValidationError("id invalide");
  if (!body || typeof body !== "object") throw new ValidationError("corps invalide");
  const { data, updated } = body as Record<string, unknown>;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ValidationError("data doit être un objet");
  if (typeof updated !== "number" || !Number.isFinite(updated) || updated < 0)
    throw new ValidationError("updated invalide");
  return { id, data: data as Record<string, unknown>, updated };
}
