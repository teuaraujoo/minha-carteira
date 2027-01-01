import { createPublicKey, type JsonWebKeyInput, type KeyObject } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleOAuthUserProfile,
} from "../../application/contracts/google-oauth.contract.js";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_VALID_ISSUERS: [string, ...string[]] = [
  "https://accounts.google.com",
  "accounts.google.com",
];
const HTTP_TIMEOUT_MS = 10_000;
const DEFAULT_JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

interface GoogleJwk {
  kty?: string;
  n?: string;
  e?: string;
  kid?: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

interface GoogleJwksCacheEntry {
  keysByKid: Map<string, GoogleJwk>;
  expiresAtMs: number;
}

export interface HttpGoogleOAuthClientConfig {
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  redirectUri?: string | undefined;
  fetchFn?: typeof fetch | undefined;
  nowFn?: (() => number) | undefined;
}

/** Cliente Google OAuth 2.0 (OIDC + PKCE) usando fetch nativo, crypto e jsonwebtoken. */
export class HttpGoogleOAuthClient implements GoogleOAuthClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;
  private readonly fetchFn: typeof fetch;
  private readonly nowFn: () => number;
  private jwksCache: GoogleJwksCacheEntry | null = null;

  constructor(config: HttpGoogleOAuthClientConfig = {}) {
    this.clientId = (config.clientId ?? process.env.GOOGLE_OAUTH_CLIENT_ID ?? "").trim();
    this.clientSecret = (
      config.clientSecret ??
      process.env.GOOGLE_OAUTH_CLIENT_SECRET ??
      ""
    ).trim();
    this.redirectUri = (config.redirectUri ?? process.env.GOOGLE_OAUTH_REDIRECT_URI ?? "").trim();
    this.fetchFn = config.fetchFn ?? fetch;
    this.nowFn = config.nowFn ?? (() => Date.now());
  }

  isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret && this.redirectUri);
  }

  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string {
    if (!this.isConfigured()) {
      throw oauthUnavailableError();
    }
    const url = new URL(GOOGLE_AUTH_URL);
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", this.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", params.state);
    url.searchParams.set("nonce", params.nonce);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("prompt", "select_account");
    return url.toString();
  }

  async exchangeCodeAndVerifyIdToken(
    params: GoogleExchangeCodeParams,
  ): Promise<GoogleOAuthUserProfile> {
    if (!this.isConfigured()) {
      throw oauthUnavailableError();
    }

    const tokenBody = new URLSearchParams({
      code: params.code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
      code_verifier: params.codeVerifier,
      grant_type: "authorization_code",
    });

    let tokenResponse: Response;
    try {
      tokenResponse = await this.fetchFn(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
    } catch (error) {
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Não foi possível validar a autenticação com o Google.",
        cause: error,
      });
    }

    if (!tokenResponse.ok) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Código de autorização Google inválido ou expirado.",
      });
    }

    let tokenPayload: unknown;
    try {
      tokenPayload = await tokenResponse.json();
    } catch (error) {
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Resposta inválida do provedor de autenticação Google.",
        cause: error,
      });
    }

    const idToken =
      tokenPayload &&
      typeof tokenPayload === "object" &&
      "id_token" in tokenPayload &&
      typeof tokenPayload.id_token === "string"
        ? tokenPayload.id_token.trim()
        : "";
    if (!idToken) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Token de identidade Google ausente na resposta.",
      });
    }

    const decodedComplete = jwt.decode(idToken, { complete: true });
    if (
      !decodedComplete ||
      typeof decodedComplete === "string" ||
      typeof decodedComplete.header.alg !== "string" ||
      decodedComplete.header.alg !== "RS256" ||
      typeof decodedComplete.header.kid !== "string" ||
      !decodedComplete.header.kid.trim()
    ) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Cabeçalho do token Google inválido.",
      });
    }

    const publicKey = await this.resolvePublicKeyByKid(decodedComplete.header.kid.trim());

    let verifiedPayload: JwtPayload | string;
    try {
      verifiedPayload = jwt.verify(idToken, publicKey, {
        algorithms: ["RS256"],
        audience: this.clientId,
        issuer: GOOGLE_VALID_ISSUERS,
        clockTimestamp: Math.floor(this.nowFn() / 1000),
      });
    } catch (error) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Token de identidade Google inválido ou expirado.",
        cause: error,
      });
    }

    if (typeof verifiedPayload === "string") {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Payload do token Google inválido.",
      });
    }

    const nonce = typeof verifiedPayload.nonce === "string" ? verifiedPayload.nonce : "";
    if (!nonce || nonce !== params.expectedNonce) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Nonce do token Google inválido.",
      });
    }

    const sub = typeof verifiedPayload.sub === "string" ? verifiedPayload.sub.trim() : "";
    const email =
      typeof verifiedPayload.email === "string"
        ? verifiedPayload.email.trim().toLowerCase()
        : "";
    const emailVerified = verifiedPayload.email_verified === true;
    const name =
      typeof verifiedPayload.name === "string" && verifiedPayload.name.trim()
        ? verifiedPayload.name.trim()
        : null;

    if (!sub || !email || !emailVerified) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "A conta Google não possui e-mail verificado.",
      });
    }

    return {
      providerAccountId: sub,
      email,
      emailVerified: true,
      name,
    };
  }

  private async resolvePublicKeyByKid(kid: string): Promise<KeyObject> {
    const nowMs = this.nowFn();
    let jwk =
      this.jwksCache && this.jwksCache.expiresAtMs > nowMs
        ? this.jwksCache.keysByKid.get(kid)
        : undefined;

    if (!jwk) {
      const refreshed = await this.fetchJwks();
      this.jwksCache = refreshed;
      jwk = refreshed.keysByKid.get(kid);
    }

    if (!jwk) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Chave pública do token Google não encontrada.",
      });
    }

    try {
      return createPublicKey({ key: jwk as JsonWebKeyInput["key"], format: "jwk" });
    } catch (error) {
      throw new AppError({
        status: 401,
        code: ErrorCode.UNAUTHORIZED,
        message: "Chave pública do token Google inválida.",
        cause: error,
      });
    }
  }

  private async fetchJwks(): Promise<GoogleJwksCacheEntry> {
    let response: Response;
    try {
      response = await this.fetchFn(GOOGLE_JWKS_URL, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
    } catch (error) {
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Não foi possível obter as chaves públicas do Google.",
        cause: error,
      });
    }

    if (!response.ok) {
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Falha ao consultar as chaves públicas do Google.",
      });
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw new AppError({
        status: 502,
        code: ErrorCode.INTERNAL_ERROR,
        message: "Formato inválido de chaves públicas do Google.",
        cause: error,
      });
    }

    const keys =
      body && typeof body === "object" && "keys" in body && Array.isArray(body.keys)
        ? (body.keys as GoogleJwk[])
        : [];
    const keysByKid = new Map<string, GoogleJwk>();
    for (const item of keys) {
      if (item && typeof item.kid === "string" && item.kid.trim()) {
        keysByKid.set(item.kid.trim(), item);
      }
    }

    const ttlMs = parseCacheControlMaxAgeMs(response.headers.get("cache-control"));
    return {
      keysByKid,
      expiresAtMs: this.nowFn() + ttlMs,
    };
  }
}

function parseCacheControlMaxAgeMs(headerValue: string | null): number {
  if (!headerValue) return DEFAULT_JWKS_CACHE_TTL_MS;
  const match = /max-age=(\d+)/i.exec(headerValue);
  if (!match) return DEFAULT_JWKS_CACHE_TTL_MS;
  const seconds = Number.parseInt(match[1] ?? "", 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return seconds * 1000;
}

function oauthUnavailableError(): AppError {
  return new AppError({
    status: 503,
    code: ErrorCode.INTERNAL_ERROR,
    message: "Login com Google não está configurado neste ambiente.",
  });
}
