/** Réponse en erreur du serveur ; `body` est le JSON renvoyé (ex. la version enregistrée lors d'un conflit 409). */
export class HttpError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super(String(status));
  }
}

/** Appel au serveur. Une session expirée renvoie vers la connexion. */
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    cache: "no-store",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) {
    location.href = "/auth/login";
    throw new HttpError(401, null);
  }
  if (!r.ok) throw new HttpError(r.status, await r.json().catch(() => null));
  return (r.status === 204 ? null : await r.json()) as T;
}
