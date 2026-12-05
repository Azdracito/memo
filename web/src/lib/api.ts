/** Appel au serveur. Une session expirée renvoie vers la connexion. */
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) {
    location.href = "/auth/login";
    throw new Error("401");
  }
  if (!r.ok) throw new Error(String(r.status));
  return (r.status === 204 ? null : await r.json()) as T;
}
