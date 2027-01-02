import assert from "node:assert/strict";
import test from "node:test";
import { Router } from "express";
import type { AddressInfo } from "node:net";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import type { AuthUser, RegisterUserInput } from "../../src/modules/users/index.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserStatus, UserRoles } from "../../src/modules/users/domain/enums/users.enums.js";
import type {
  JwtProvider,
  TokenHasher,
  VerifiedOnboardingToken,
  VerifiedToken,
} from "../../src/modules/auth/application/contracts/auth.contracts.js";
import type { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { RefreshToken } from "../../src/modules/auth/domain/entities/refresh-token.entity.js";
import { ACCESS_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS } from "../../src/modules/auth/domain/constants/auth.constants.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { AUTH_COOKIE_NAMES, AUTH_COOKIE_PATHS } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import { createApp } from "../../src/app/app.js";

const origin = "https://carteira.example";
const now = new Date("2026-10-17T12:00:00.000Z");

interface TestAuthRouterDeps {
  authService: Partial<AuthService>;
  tokenHasher: TokenHasher;
  jwtProvider: JwtProvider;
  userService: Partial<UserService>;
  refreshTokenRepository: IRefreshTokenRepository;
  allowedOrigins: string[];
}

async function withServer(
  run: (baseUrl: string) => Promise<void>,
  overrides: Partial<TestAuthRouterDeps> = {},
): Promise<void> {
  const deps = createDependencies(overrides);
  const authRouter = createAuthRouter(
    deps.authService as AuthService,
    deps.tokenHasher,
    deps.jwtProvider,
    deps.userService as UserService,
    deps.refreshTokenRepository,
    deps.allowedOrigins,
  );
  const app = createApp({
    authRouter,
    usersRouter: Router(),
    logger: noopLogger,
    allowedOrigins: deps.allowedOrigins,
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${address.port}/api/v1/auth`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function verified(type: VerifiedToken["type"]): VerifiedToken {
  return {
    userId: "user-1",
    sessionId: "session-1",
    tokenId: "token-1",
    type,
    issuer: "minha-carteira-api",
    issuedAt: now,
    expiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_MS),
  };
}

function verifiedOnboarding(email = "teco@example.com"): VerifiedOnboardingToken {
  return {
    email,
    challengeId: "challenge-onb-1",
    tokenId: "token-onb-1",
    type: "onboarding",
    issuer: "minha-carteira-api",
    issuedAt: now,
    expiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_MS),
  };
}

function createDependencies(overrides: Partial<TestAuthRouterDeps> = {}): TestAuthRouterDeps {
  const user: AuthUser = {
    id: "user-1",
    role: UserRoles.USER,
    capabilities: [],
    status: UserStatus.ACTIVE,
  };
  const session = new RefreshToken({
    id: "session-1",
    userId: user.id,
    tokenHash: "hash",
    issuedAt: now,
    expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
    lastUsedAt: null,
    revokedAt: null,
    userAgent: null,
    ipAddress: null,
    revokeReason: null,
    createdAt: now,
    updatedAt: now,
  });
  const jwtProvider: JwtProvider = {
    signAccessToken: async () => "access-next",
    signRefreshToken: async () => "refresh-new",
    signOnboardingToken: async () => "onboarding-token",
    verifyAccessToken: async () => verified("access"),
    verifyRefreshToken: async () => verified("refresh"),
    verifyOnboardingToken: async () => verifiedOnboarding(),
  };
  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async () => session,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };
  const userService: Partial<UserService> = {
    findCredentialsByIdentifier: async () => ({
      id: user.id,
      email: "teco@example.com",
      passwordHash: "password-hash",
      status: UserStatus.ACTIVE,
    }),
    findActiveUserById: async () => user,
    registerUser: async (input: RegisterUserInput) => ({
      id: "new-user",
      username: input.username,
      name: input.name,
      email: input.email,
      phone: input.phone,
      role: UserRoles.USER,
      capabilities: [],
      status: UserStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      inactivatedAt: null,
    }),
  };
  const tokenHasher: TokenHasher = {
    hash: async () => "hash",
    matches: async (token, hash) => token === "refresh-token" && hash === "hash",
  };
  const authService: Partial<AuthService> = {
    login: async () => ({
      sent: true,
      challengeId: "challenge-login-1",
      nextAttemptAt: new Date(now.getTime() + 45_000),
    }),
    refresh: async () => ({ accessToken: "access-refreshed" }),
    logout: async () => undefined,
    requestPasswordReset: async () => undefined,
    confirmPasswordReset: async () => undefined,
    requestAccountReactivation: async () => undefined,
    confirmAccountReactivation: async () => undefined,
    registerWithInviteGuard: async (input) => ({
      id: "new-user",
      username: input.username,
      name: input.name,
      email: input.email,
      phone: input.phone,
      role: UserRoles.USER,
      capabilities: [],
      status: UserStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      inactivatedAt: null,
    }),
    issueSessionForUser: async () => ({
      accessToken: "registered-access-token",
      refreshToken: "registered-refresh-token",
    }),
  };
  return {
    authService,
    tokenHasher,
    jwtProvider,
    userService,
    refreshTokenRepository,
    allowedOrigins: [origin],
    ...overrides,
  };
}

async function issueCsrf(baseUrl: string): Promise<{ cookie: string; token: string }> {
  const response = await fetch(`${baseUrl}/csrf`, { headers: { Origin: origin } });
  assert.equal(response.status, 200);
  const token = (await response.json() as { data: { token: string } }).data.token;
  const cookieHeader = response.headers.get("set-cookie");
  assert.ok(cookieHeader?.includes(`${AUTH_COOKIE_NAMES.csrf}=${token}`));
  assert.ok(cookieHeader?.includes("HttpOnly"));
  assert.ok(cookieHeader?.includes("Secure"));
  assert.ok(cookieHeader?.includes("SameSite=None"));
  assert.ok(cookieHeader?.includes(`Path=${AUTH_COOKIE_PATHS.csrf}`));
  assert.equal(response.headers.get("cache-control"), "no-store, private");
  assert.equal(response.headers.get("pragma"), "no-cache");
  return { cookie: `${AUTH_COOKIE_NAMES.csrf}=${token}`, token };
}

test("GET /csrf define cookie seguro e retorna token para header", async () => {
  await withServer(async (baseUrl) => {
    const result = await issueCsrf(baseUrl);
    assert.equal(result.token.length, 43);
  });
});

test("solicitação de reset exige CSRF e responde 202 com mensagem neutra", async () => {
  const defaults = createDependencies();
  let received: {
    email: string;
    metadata: {
      location: { latitude: number; longitude: number } | null;
      userAgent: string | null;
      ipAddress: string | null;
      deviceId: string | null;
    };
  } | undefined;
  const authService: Partial<AuthService> = {
    ...defaults.authService,
    requestPasswordReset: async (input) => { received = input; },
  };
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/password-reset`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: csrf.cookie,
        "X-CSRF-Token": csrf.token,
        "User-Agent": "Teste HTTP",
      },
      body: JSON.stringify({
        email: "TECO@example.com",
        metadata: { location: { latitude: -3.7, longitude: -38.5 }, deviceId: "navegador-1" },
      }),
    });
    assert.equal(response.status, 202);
    assert.match(JSON.stringify(await response.json()), /Se o e-mail estiver cadastrado/);
    assert.equal(received?.email, "teco@example.com");
    assert.deepEqual(received?.metadata.location, { latitude: -3.7, longitude: -38.5 });
    assert.equal(received?.metadata.deviceId, "navegador-1");
    assert.equal(received?.metadata.userAgent, "Teste HTTP");
    assert.equal(received?.metadata.ipAddress, "127.0.0.1");
  }, { authService });
});

test("confirmação de reset valida os dados, responde 204 e não inicia sessão", async () => {
  const defaults = createDependencies();
  let receivedToken: string | undefined;
  const authService: Partial<AuthService> = {
    ...defaults.authService,
    confirmPasswordReset: async (input) => { receivedToken = input.token; },
  };
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/password-reset/confirm`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: csrf.cookie,
        "X-CSRF-Token": csrf.token,
      },
      body: JSON.stringify({
        token: "challenge.secret",
        password: "senha-nova-segura",
        passwordConfirmation: "senha-nova-segura",
      }),
    });
    assert.equal(response.status, 204);
    assert.equal(receivedToken, "challenge.secret");
    assert.equal(response.headers.get("set-cookie"), null);
  }, { authService });
});

test("login valida CSRF, retorna desafio MFA e não emite cookies de sessão antes do código", async () => {
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: csrf.cookie,
        "X-CSRF-Token": csrf.token,
      },
      body: JSON.stringify({ identifier: "teco", password: " senha " }),
    });
    assert.equal(response.status, 200);
    const body = await response.json() as { data: { sent: boolean; challengeId: string; nextAttemptAt: string } };
    assert.equal(body.data.sent, true);
    assert.equal(body.data.challengeId, "challenge-login-1");
    assert.equal(response.headers.get("set-cookie"), null);
  });
});

test("requisições mutáveis rejeitam origem não autorizada e token CSRF divergente", async () => {
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const badOrigin = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { Origin: "https://malicioso.example", "Content-Type": "application/json", Cookie: csrf.cookie, "X-CSRF-Token": csrf.token },
      body: JSON.stringify({ identifier: "teco", password: "senha" }),
    });
    assert.equal(badOrigin.status, 403);

    const badToken = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: csrf.cookie, "X-CSRF-Token": "outro-token" },
      body: JSON.stringify({ identifier: "teco", password: "senha" }),
    });
    assert.equal(badToken.status, 403);

    const missingOrigin = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: csrf.cookie, "X-CSRF-Token": csrf.token },
      body: JSON.stringify({ identifier: "teco", password: "senha" }),
    });
    assert.equal(missingOrigin.status, 403);

    const missingCookie = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", "X-CSRF-Token": csrf.token },
      body: JSON.stringify({ identifier: "teco", password: "senha" }),
    });
    assert.equal(missingCookie.status, 403);
  });
});

test("refresh usa refresh cookie e devolve somente novo access cookie com 204", async () => {
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: `${csrf.cookie}; ${AUTH_COOKIE_NAMES.refresh}=refresh-token`,
        "X-CSRF-Token": csrf.token,
      },
    });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
    assert.ok((response.headers.get("set-cookie") ?? "").includes(`${AUTH_COOKIE_NAMES.access}=access-refreshed`));
  });
});

test("/me retorna apenas contexto autenticado e logout limpa cookies", async () => {
  await withServer(async (baseUrl) => {
    const me = await fetch(`${baseUrl}/me`, { headers: { Cookie: `${AUTH_COOKIE_NAMES.access}=access-token` } });
    assert.equal(me.status, 200);
    assert.deepEqual((await me.json() as { data: unknown }).data, {
      userId: "user-1",
      sessionId: "session-1",
      role: UserRoles.USER,
    });

    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: `${csrf.cookie}; ${AUTH_COOKIE_NAMES.access}=access-token; ${AUTH_COOKIE_NAMES.refresh}=refresh-token`,
        "X-CSRF-Token": csrf.token,
      },
    });
    assert.equal(response.status, 204);
    const cookies = response.headers.get("set-cookie") ?? "";
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.access}=`));
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.refresh}=`));
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.csrf}=`));
    assert.ok(cookies.includes("HttpOnly"));
    assert.ok(cookies.includes("Secure"));
    assert.ok(cookies.includes("SameSite=None"));
  });
});

test("logout inválido ainda limpa cookies sem revogar uma sessão desconhecida", async () => {
  const defaults = createDependencies();
  let revokedSessionId: string | null | undefined;
  const authService: Partial<AuthService> = {
    ...defaults.authService,
    logout: async (input) => { revokedSessionId = input.sessionId; },
  };
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: csrf.cookie,
        "X-CSRF-Token": csrf.token,
      },
    });
    assert.equal(response.status, 204);
    assert.equal(revokedSessionId, null);
    const cookies = response.headers.get("set-cookie") ?? "";
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.access}=`));
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.refresh}=`));
  }, { authService });
});

test("logout usa refresh válido quando o access token expirou", async () => {
  const defaults = createDependencies();
  let revokedSessionId: string | null | undefined;
  const jwtProvider: JwtProvider = {
    ...defaults.jwtProvider,
    verifyAccessToken: async () => { throw new Error("Token expirado."); },
    verifyRefreshToken: async () => verified("refresh"),
  };
  const authService: Partial<AuthService> = {
    ...defaults.authService,
    logout: async (input) => { revokedSessionId = input.sessionId; },
  };
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: `${csrf.cookie}; ${AUTH_COOKIE_NAMES.access}=expirado; ${AUTH_COOKIE_NAMES.refresh}=refresh-token`,
        "X-CSRF-Token": csrf.token,
      },
    });
    assert.equal(response.status, 204);
    assert.equal(revokedSessionId, "session-1");
  }, { jwtProvider, authService });
});

test("refresh e logout também bloqueiam operações sem CSRF", async () => {
  const defaults = createDependencies();
  let refreshCalls = 0;
  let logoutCalls = 0;
  await withServer(async (baseUrl) => {
    const refresh = await fetch(`${baseUrl}/refresh`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.refresh}=refresh-token` },
    });
    const logout = await fetch(`${baseUrl}/logout`, {
      method: "POST",
      headers: { Origin: origin, Cookie: `${AUTH_COOKIE_NAMES.access}=access-token` },
    });
    assert.equal(refresh.status, 403);
    assert.equal(logout.status, 403);
    assert.equal(refreshCalls, 0);
    assert.equal(logoutCalls, 0);
  }, {
    authService: {
      ...defaults.authService,
      refresh: async () => { refreshCalls += 1; return { accessToken: "access" }; },
      logout: async () => { logoutCalls += 1; },
    },
  });
});

test("cadastro com onboarding válido delega registro, inicia sessão e limpa cookie de onboarding", async () => {
  const defaults = createDependencies();
  let received: RegisterUserInput | undefined;
  const authService: Partial<AuthService> = {
    ...defaults.authService,
    registerWithInviteGuard: async (input) => {
      received = input;
      return {
        id: "new-user",
        username: input.username,
        name: input.name,
        email: input.email,
        phone: input.phone,
        role: UserRoles.USER,
        capabilities: [],
        status: UserStatus.ACTIVE,
        createdAt: now,
        updatedAt: now,
        inactivatedAt: null,
      };
    },
  };
  await withServer(async (baseUrl) => {
    const csrf = await issueCsrf(baseUrl);
    const response = await fetch(`${baseUrl}/register`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: `${csrf.cookie}; ${AUTH_COOKIE_NAMES.onboarding}=onboarding-token`,
        "X-CSRF-Token": csrf.token,
      },
      body: JSON.stringify({
        username: "teco_user",
        name: "Teco Usuario",
        email: "teco@example.com",
        phone: "+5585999999999",
        password: "senha segura",
      }),
    });
    assert.equal(response.status, 201);
    assert.equal(received?.username, "teco_user");
    const cookies = response.headers.get("set-cookie") ?? "";
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.access}=registered-access-token`));
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.refresh}=registered-refresh-token`));
    assert.ok(cookies.includes(`${AUTH_COOKIE_NAMES.onboarding}=`));
  }, { authService });
});
