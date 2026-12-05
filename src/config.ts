/** Configuration lue une seule fois depuis l'environnement. */
export interface Config {
  port: number;
  publicUrl: URL;
  dataDir: string;
  oidc: {
    issuer: URL;
    clientId: string;
    clientSecret?: string;
    scopes: string;
  };
  /** Compte(s) autorisé(s) : les notes ne sont pas cloisonnées par utilisateur. */
  allowedEmails: Set<string>;
  sessionTtlMs: number;
  secureCookies: boolean;
}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

function positive(env: Env, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} doit être un nombre positif`);
  return value;
}

export function loadConfig(env: Env = process.env): Config {
  const publicUrl = new URL(required(env, "PUBLIC_URL"));
  return {
    port: positive(env, "PORT", 3000),
    publicUrl,
    dataDir: env.DATA_DIR?.trim() || "./data",
    oidc: {
      issuer: new URL(required(env, "OIDC_ISSUER")),
      clientId: required(env, "OIDC_CLIENT_ID"),
      clientSecret: env.OIDC_CLIENT_SECRET?.trim() || undefined,
      scopes: env.OIDC_SCOPES?.trim() || "openid profile email",
    },
    allowedEmails: new Set(
      required(env, "ALLOWED_EMAILS")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
    sessionTtlMs: positive(env, "SESSION_DAYS", 30) * 24 * 3600 * 1000,
    secureCookies: publicUrl.protocol === "https:",
  };
}
