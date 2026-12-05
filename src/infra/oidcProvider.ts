import * as oidc from "openid-client";
import type { Config } from "../config";
import type { Identity, IdentityProvider, LoginRequest } from "../ports";

/**
 * Connexion OpenID Connect (flux "authorization code" + PKCE).
 * Compatible Authelia, Authentik, Keycloak, Zitadel, Pocket ID, Google…
 */
export class OidcProvider implements IdentityProvider {
  private configuration?: Promise<oidc.Configuration>;
  private readonly redirectUri: string;

  constructor(private readonly config: Config) {
    this.redirectUri = new URL("/auth/callback", config.publicUrl).href;
  }

  /** Découverte paresseuse et réessayée : le fournisseur peut démarrer après l'application. */
  private discover(): Promise<oidc.Configuration> {
    const { issuer, clientId, clientSecret } = this.config.oidc;
    this.configuration ??= oidc
      .discovery(
        issuer,
        clientId,
        clientSecret,
        clientSecret ? undefined : oidc.None(),
        issuer.protocol === "http:" ? { execute: [oidc.allowInsecureRequests] } : undefined,
      )
      .catch((error) => {
        this.configuration = undefined;
        throw error;
      });
    return this.configuration;
  }

  async startLogin(): Promise<LoginRequest> {
    const configuration = await this.discover();
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: this.redirectUri,
      scope: this.config.oidc.scopes,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
    });
    return { url, state, verifier };
  }

  async finishLogin(callbackUrl: URL, state: string, verifier: string): Promise<Identity> {
    const configuration = await this.discover();
    const tokens = await oidc.authorizationCodeGrant(configuration, callbackUrl, {
      pkceCodeVerifier: verifier,
      expectedState: state,
    });
    const claims = tokens.claims();
    if (!claims) throw new Error("Le fournisseur n'a pas renvoyé d'id_token");
    let info: Record<string, unknown> = claims;
    if (!claims.email && tokens.access_token) {
      info = { ...claims, ...(await oidc.fetchUserInfo(configuration, tokens.access_token, claims.sub)) };
    }
    const email = typeof info.email === "string" ? info.email : "";
    const name =
      [info.name, info.preferred_username, email].find((v): v is string => typeof v === "string" && v !== "") ??
      claims.sub;
    return { name, email, idToken: tokens.id_token };
  }

  async logoutUrl(idToken?: string): Promise<URL | null> {
    const configuration = await this.discover();
    if (!configuration.serverMetadata().end_session_endpoint) return null;
    return oidc.buildEndSessionUrl(configuration, {
      post_logout_redirect_uri: this.config.publicUrl.href,
      ...(idToken ? { id_token_hint: idToken } : {}),
    });
  }
}
