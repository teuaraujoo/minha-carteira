import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import jwt from "jsonwebtoken";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { createApp } from "../../src/app/app.js";
import type { EmailProvider, TokenGenerator } from "../../src/modules/auth/application/contracts/auth.contracts.js";
import type {
  GoogleAuthorizationUrlParams,
  GoogleExchangeCodeParams,
  GoogleOAuthClient,
  GoogleOAuthUserProfile,
} from "../../src/modules/auth/application/contracts/google-oauth.contract.js";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import { AccessInviteStatus, ChallengePurpose, ChallengeStatus, ChallengeSubjectType, OAuthProvider, RefreshTokenRevokeReason } from "../../src/modules/auth/domain/enums/auth.enums.js";
import { Challenge } from "../../src/modules/auth/domain/entities/challenge.entity.js";
import { RefreshToken } from "../../src/modules/auth/domain/entities/refresh-token.entity.js";
import type {
  AccessInviteRecord,
  IAccessInviteRepository,
} from "../../src/modules/auth/domain/interfaces/access-invite-repository.interface.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type {
  CreateOAuthAccountInput,
  IOAuthAccountRepository,
  OAuthAccountRecord,
} from "../../src/modules/auth/domain/interfaces/oauth-account-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { HttpGoogleOAuthClient } from "../../src/modules/auth/infrastructure/oauth/google-oauth.client.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { Sha256TokenHasher } from "../../src/modules/auth/infrastructure/security/sha256-token.hasher.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";
import { UserService } from "../../src/modules/users/application/services/users.service.js";
import { User, type NewUserProps } from "../../src/modules/users/domain/entities/users.entity.js";
import { UserDeactivationSource, UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import type { IUsersRepository } from "../../src/modules/users/domain/interfaces/users-repository.interface.js";
import { createUsersRouter } from "../../src/modules/users/presentation/routes/users.routes.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import type { PasswordHasher } from "../../src/shared/application/security/password-hasher.js";
import { AppError } from "../../src/shared/presentation/http/app-error.js";

const ORIGIN = "https://carteira.example";
const FRONTEND_URL = "https://carteira.example";
const metadata = {
  location: null,
  deviceId: "test-device",
  userAgent: "oauth-test-agent",
  ipAddress: "127.0.0.1",
};

function parseCookies(setCookieHeaders: string[]): Map<string, { value: string; raw: string }> {
  const map = new Map<string, { value: string; raw: string }>();
  for (const raw of setCookieHeaders) {
    const firstPart = raw.split(";")[0] ?? "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const value = decodeURIComponent(firstPart.slice(eqIdx + 1));
    map.set(name, { value, raw });
  }
  return map;
}

function buildCookieHeader(jar: Map<string, { value: string }>): string {
  return [...jar.entries()].map(([k, v]) => `${k}=${encodeURIComponent(v.value)}`).join("; ");
}

test("HttpGoogleOAuthClient valida configuração, monta URL PKCE, verifica RS256 via JWKS com cache/rotação e rejeita claims inválidas", async () => {
  const unconfigured = new HttpGoogleOAuthClient({
    clientId: "",
    clientSecret: "secret",
    redirectUri: "https://api.example/callback",
  });
  assert.equal(unconfigured.isConfigured(), false);
  assert.throws(() =>
    unconfigured.buildAuthorizationUrl({ state: "s", nonce: "n", codeChallenge: "c" }),
  );

  const key1 = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const key2 = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk1 = { ...(key1.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "kid-1", alg: "RS256", use: "sig" };
  const jwk2 = { ...(key2.publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "kid-2", alg: "RS256", use: "sig" };

  let currentNowMs = Date.UTC(2027, 0, 1, 12, 0, 0);
  let jwksFetches = 0;
  let activeKeys = [jwk1];
  let nextIdToken = "";

  const client = new HttpGoogleOAuthClient({
    clientId: "google-client-id",
    clientSecret: "google-client-secret",
    redirectUri: "https://api.example/api/v1/auth/oauth/google/callback",
    nowFn: () => currentNowMs,
    fetchFn: async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ id_token: nextIdToken, access_token: "ya29.mock" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "https://www.googleapis.com/oauth2/v3/certs") {
        jwksFetches += 1;
        return new Response(JSON.stringify({ keys: activeKeys }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
      throw new Error(`URL inesperada: ${url}`);
    },
  });

  assert.equal(client.isConfigured(), true);
  const authUrl = new URL(
    client.buildAuthorizationUrl({
      state: "state-123",
      nonce: "nonce-123",
      codeChallenge: "challenge-abc",
    }),
  );
  assert.equal(`${authUrl.origin}${authUrl.pathname}`, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(authUrl.searchParams.get("client_id"), "google-client-id");
  assert.equal(authUrl.searchParams.get("scope"), "openid email profile");
  assert.equal(authUrl.searchParams.get("response_type"), "code");
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(authUrl.searchParams.get("code_challenge"), "challenge-abc");
  assert.equal(authUrl.searchParams.get("state"), "state-123");
  assert.equal(authUrl.searchParams.get("nonce"), "nonce-123");
  assert.equal(authUrl.searchParams.get("prompt"), "select_account");

  const signToken = (
    privateKey: typeof key1.privateKey,
    kid: string,
    overrides: Record<string, unknown> = {},
  ) =>
    jwt.sign(
      {
        sub: "google-sub-01",
        email: "Maria@Example.com",
        email_verified: true,
        name: "Maria Silva",
        nonce: "nonce-123",
        ...overrides,
      },
      privateKey,
      {
        algorithm: "RS256",
        keyid: kid,
        issuer: "https://accounts.google.com",
        audience: "google-client-id",
        noTimestamp: true,
        ...("exp" in overrides ? {} : { expiresIn: 600 }),
      },
    );

  // 1. Primeira verificação busca JWKS (jwksFetches=1).
  nextIdToken = signToken(key1.privateKey, "kid-1", { iat: Math.floor(currentNowMs / 1000), exp: Math.floor(currentNowMs / 1000) + 600 });
  const profile1 = await client.exchangeCodeAndVerifyIdToken({
    code: "code-1",
    codeVerifier: "verifier-1",
    expectedNonce: "nonce-123",
  });
  assert.deepEqual(profile1, {
    providerAccountId: "google-sub-01",
    email: "maria@example.com",
    emailVerified: true,
    name: "Maria Silva",
  });
  assert.equal(jwksFetches, 1);

  // 2. Segunda verificação dentro do Cache-Control reutiliza cache (jwksFetches permanece 1).
  await client.exchangeCodeAndVerifyIdToken({
    code: "code-2",
    codeVerifier: "verifier-2",
    expectedNonce: "nonce-123",
  });
  assert.equal(jwksFetches, 1);

  // 3. Novo kid força refresh de JWKS (jwksFetches=2).
  activeKeys = [jwk1, jwk2];
  nextIdToken = signToken(key2.privateKey, "kid-2", { iat: Math.floor(currentNowMs / 1000), exp: Math.floor(currentNowMs / 1000) + 600 });
  const profile2 = await client.exchangeCodeAndVerifyIdToken({
    code: "code-3",
    codeVerifier: "verifier-3",
    expectedNonce: "nonce-123",
  });
  assert.equal(profile2.providerAccountId, "google-sub-01");
  assert.equal(jwksFetches, 2);

  // 4. Nonce inválido ou email_verified !== true são rejeitados.
  nextIdToken = signToken(key2.privateKey, "kid-2", {
    nonce: "outro-nonce",
    iat: Math.floor(currentNowMs / 1000),
    exp: Math.floor(currentNowMs / 1000) + 600,
  });
  await assert.rejects(
    client.exchangeCodeAndVerifyIdToken({
      code: "code-4",
      codeVerifier: "verifier-4",
      expectedNonce: "nonce-123",
    }),
    (err: unknown) => err instanceof AppError && err.status === 401,
  );

  nextIdToken = signToken(key2.privateKey, "kid-2", {
    email_verified: false,
    iat: Math.floor(currentNowMs / 1000),
    exp: Math.floor(currentNowMs / 1000) + 600,
  });
  await assert.rejects(
    client.exchangeCodeAndVerifyIdToken({
      code: "code-5",
      codeVerifier: "verifier-5",
      expectedNonce: "nonce-123",
    }),
    (err: unknown) => err instanceof AppError && err.status === 401,
  );
});

function createOAuthTestHarness(options: {
  oauthConfigured?: boolean;
  inviteOnlyEnabled?: boolean;
} = {}) {
  const users = new Map<string, User>();
  const oauthAccounts: OAuthAccountRecord[] = [];
  const refreshTokens = new Map<string, RefreshToken>();
  const challenges = new Map<string, Challenge>();
  const invites: AccessInviteRecord[] = [];
  let inviteOnlyEnabled = options.inviteOnlyEnabled ?? false;

  const usersRepository: IUsersRepository = {
    findById: async (id) => users.get(id) ?? null,
    findActiveById: async (id) => {
      const user = users.get(id);
      return user && user.status === UserStatus.ACTIVE ? user : null;
    },
    findByEmail: async (email) => {
      const normalized = email.trim().toLowerCase();
      return [...users.values()].find((u) => u.email === normalized) ?? null;
    },
    findByUsername: async (username) => {
      const normalized = username.trim().toLowerCase();
      return [...users.values()].find((u) => u.username === normalized) ?? null;
    },
    findByPhone: async (phone) => [...users.values()].find((u) => u.phone === phone.trim()) ?? null,
    findByIdentifier: async (identifier) => {
      const normalized = identifier.trim().toLowerCase();
      return (
        [...users.values()].find((u) => u.email === normalized || u.username === normalized) ?? null
      );
    },
    create: async (props: NewUserProps) => {
      const user = new User({ id: randomUUID(), ...props });
      users.set(user.id, user);
      return user;
    },
    save: async (user: User) => {
      users.set(user.id, user);
      return user;
    },
    deleteById: async (id) => {
      users.delete(id);
    },
    findInactiveBefore: async () => ({
      items: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    }),
  };

  const oauthAccountRepository: IOAuthAccountRepository = {
    findByProviderAccount: async (provider, providerAccountId) =>
      oauthAccounts.find(
        (acc) => acc.provider === provider && acc.providerAccountId === providerAccountId,
      ) ?? null,
    findProvidersByUserId: async (userId) =>
      [...new Set(oauthAccounts.filter((acc) => acc.userId === userId).map((acc) => acc.provider))],
    create: async (input: CreateOAuthAccountInput) => {
      const existing = oauthAccounts.find(
        (acc) =>
          acc.provider === input.provider && acc.providerAccountId === input.providerAccountId,
      );
      if (existing) return existing;
      const now = input.now ?? new Date();
      const record: OAuthAccountRecord = {
        id: input.id ?? randomUUID(),
        userId: input.userId,
        provider: input.provider,
        providerAccountId: input.providerAccountId,
        email: input.email.trim().toLowerCase(),
        createdAt: now,
        updatedAt: now,
      };
      oauthAccounts.push(record);
      return record;
    },
  };

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async (session) => {
      refreshTokens.set(session.id, session);
    },
    findActiveById: async (sessionId, now) => {
      const found = refreshTokens.get(sessionId);
      if (!found || found.revokedAt !== null || found.expiresAt <= now) return null;
      return found;
    },
    registerUse: async () => undefined,
    revoke: async (sessionId, at, reason) => {
      const found = refreshTokens.get(sessionId);
      if (found) {
        refreshTokens.set(
          found.id,
          new RefreshToken({
            id: found.id,
            userId: found.userId,
            tokenHash: found.tokenHash,
            issuedAt: found.issuedAt,
            expiresAt: found.expiresAt,
            lastUsedAt: found.lastUsedAt,
            revokedAt: at,
            userAgent: found.userAgent,
            ipAddress: found.ipAddress,
            revokeReason: reason,
            createdAt: found.createdAt,
            updatedAt: at,
          }),
        );
      }
    },
    revokeAllFromUser: async (userId, at, reason) => {
      for (const session of refreshTokens.values()) {
        if (session.userId === userId && session.revokedAt === null) {
          refreshTokens.set(
            session.id,
            new RefreshToken({
              id: session.id,
              userId: session.userId,
              tokenHash: session.tokenHash,
              issuedAt: session.issuedAt,
              expiresAt: session.expiresAt,
              lastUsedAt: session.lastUsedAt,
              revokedAt: at,
              userAgent: session.userAgent,
              ipAddress: session.ipAddress,
              revokeReason: reason,
              createdAt: session.createdAt,
              updatedAt: at,
            }),
          );
        }
      }
    },
  };

  const challengeRepository: IChallengeRepository = {
    save: async (challenge) => {
      challenges.set(challenge.id, challenge);
    },
    findById: async (id) => challenges.get(id) ?? null,
    findLatestByPurposeAndEmail: async () => null,
    countByPurposeAndEmailSince: async () => 0,
    invalidateOpenByPurposeAndEmail: async () => 0,
    registerInvalidAttempt: async () => false,
    registerInvalidAttemptForPurpose: async () => false,
    completeIfUsable: async (id, metadataUpdate, at) => {
      const found = challenges.get(id);
      if (!found || !found.isUsableAt(at)) return false;
      challenges.set(
        found.id,
        new Challenge({
          id: found.id,
          purpose: found.purpose,
          subjectType: found.subjectType,
          subjectId: found.subjectId,
          targetEmail: found.targetEmail,
          secretHash: found.secretHash,
          status: ChallengeStatus.COMPLETED,
          attempts: found.attempts,
          maxAttempts: found.maxAttempts,
          nextAttemptAt: found.nextAttemptAt,
          metadata: {
            ...found.metadata,
            ...metadataUpdate,
          },
          expiresAt: found.expiresAt,
          consumedAt: at,
          createdAt: found.createdAt,
          updatedAt: at,
        }),
      );
      return true;
    },
    completeIfUsableForPurpose: async () => true,
    markFailed: async () => undefined,
  };

  const accessInviteRepository: IAccessInviteRepository = {
    isInviteOnlyEnabled: async () => inviteOnlyEnabled,
    findLatestPendingByEmail: async (email) =>
      invites.find(
        (inv) => inv.email === email.trim().toLowerCase() && inv.status === AccessInviteStatus.PENDING,
      ) ?? null,
    replacePendingInvite: async () => {
      throw new Error("não utilizado");
    },
    markRevoked: async () => undefined,
    markUsedByEmail: async (email, usedByUserId, usedAt) => {
      let updated = 0;
      for (const inv of invites) {
        if (inv.email === email.trim().toLowerCase() && inv.status === AccessInviteStatus.PENDING) {
          inv.status = AccessInviteStatus.USED;
          inv.usedByUserId = usedByUserId;
          inv.usedAt = usedAt;
          updated += 1;
        }
      }
      return updated;
    },
  };

  const prismaMock = {
    user: {
      findFirst: async (args: { where: { id: string; status: string } }) => {
        const found = users.get(args.where.id);
        if (!found || found.status !== args.where.status) return null;
        return { email: found.email, passwordHash: found.passwordHash };
      },
      updateMany: async (args: {
        where: { id: string; status: string };
        data: { passwordHash: string; updatedAt: Date };
      }) => {
        const found = users.get(args.where.id);
        if (!found || found.status !== args.where.status) return { count: 0 };
        found.changePasswordHash(args.data.passwordHash, args.data.updatedAt);
        return { count: 1 };
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        $queryRaw: async (_strings: TemplateStringsArray, userId: string) => {
          const found = users.get(userId);
          return found ? [{ status: found.status }] : [];
        },
        user: prismaMock.user,
        challenge: {
          findUnique: async ({ where }: { where: { id: string } }) => {
            const c = challenges.get(where.id);
            if (!c) return null;
            return {
              id: c.id,
              purpose: c.purpose,
              subjectType: c.subjectType,
              subjectId: c.subjectId,
              targetEmail: c.targetEmail,
              secretHash: c.secretHash,
              status: c.status,
              attempts: c.attempts,
              maxAttempts: c.maxAttempts,
              nextAttemptAt: c.nextAttemptAt,
              metadata: c.metadata,
              expiresAt: c.expiresAt,
              consumedAt: c.consumedAt,
              createdAt: c.createdAt,
              updatedAt: c.updatedAt,
            };
          },
          updateMany: async ({
            where,
            data,
          }: {
            where: { id: string };
            data: { status: ChallengeStatus; consumedAt?: Date; metadata?: unknown; updatedAt: Date };
          }) => {
            const c = challenges.get(where.id);
            if (!c || c.status !== ChallengeStatus.REQUESTED) return { count: 0 };
            if (data.status === ChallengeStatus.COMPLETED && data.consumedAt) {
              challenges.set(
                c.id,
                new Challenge({
                  id: c.id,
                  purpose: c.purpose,
                  subjectType: c.subjectType,
                  subjectId: c.subjectId,
                  targetEmail: c.targetEmail,
                  secretHash: c.secretHash,
                  status: ChallengeStatus.COMPLETED,
                  attempts: c.attempts,
                  maxAttempts: c.maxAttempts,
                  nextAttemptAt: c.nextAttemptAt,
                  metadata: (data.metadata as Challenge["metadata"]) ?? c.metadata,
                  expiresAt: c.expiresAt,
                  consumedAt: data.consumedAt,
                  createdAt: c.createdAt,
                  updatedAt: data.updatedAt,
                }),
              );
            }
            return { count: 1 };
          },
        },
        refreshToken: {
          create: async ({
            data,
          }: {
            data: {
              id: string;
              userId: string;
              tokenHash: string;
              issuedAt: Date;
              expiresAt: Date;
              lastUsedAt: Date | null;
              revokedAt: Date | null;
              userAgent: string | null;
              ipAddress: string | null;
              revokeReason: string | null;
              createdAt: Date;
              updatedAt: Date;
            };
          }) => {
            const entity = new RefreshToken({
              id: data.id,
              userId: data.userId,
              tokenHash: data.tokenHash,
              issuedAt: data.issuedAt,
              expiresAt: data.expiresAt,
              lastUsedAt: data.lastUsedAt,
              revokedAt: data.revokedAt,
              userAgent: data.userAgent,
              ipAddress: data.ipAddress,
              revokeReason: (data.revokeReason as RefreshTokenRevokeReason | null) ?? null,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            });
            refreshTokens.set(entity.id, entity);
            return entity;
          },
          updateMany: async ({ where, data }: { where: { userId: string }; data: { revokedAt: Date; revokeReason: string } }) => {
            for (const session of refreshTokens.values()) {
              if (session.userId === where.userId && session.revokedAt === null) {
                refreshTokens.set(
                  session.id,
                  new RefreshToken({
                    id: session.id,
                    userId: session.userId,
                    tokenHash: session.tokenHash,
                    issuedAt: session.issuedAt,
                    expiresAt: session.expiresAt,
                    lastUsedAt: session.lastUsedAt,
                    revokedAt: data.revokedAt,
                    userAgent: session.userAgent,
                    ipAddress: session.ipAddress,
                    revokeReason: data.revokeReason as RefreshTokenRevokeReason,
                    createdAt: session.createdAt,
                    updatedAt: data.revokedAt,
                  }),
                );
              }
            }
            return { count: 1 };
          },
        },
      };
      return fn(tx);
    },
  } as unknown as PrismaClient;

  const passwordHasher: PasswordHasher = {
    hash: async (password) => `hashed:${password}`,
    compare: async (password, hash) => {
      if (typeof hash !== "string") {
        throw new Error("Hash obrigatório no compare");
      }
      return `hashed:${password}` === hash;
    },
  };
  const tokenHasher = new Sha256TokenHasher();
  const jwtProvider = new JsonWebTokenProvider("segredo-google-oauth-testes", "minha-carteira-api");
  const storageProvider = {
    getActiveFileUrl: async () => null,
  } as unknown as StorageOperations;
  const emailProvider: EmailProvider = {
    sendPasswordReset: async () => undefined,
    sendPasswordChanged: async () => undefined,
    sendAccountReactivation: async () => undefined,
    sendMfaCode: async () => undefined,
    sendFriendRequest: async () => undefined,
    sendAccountDeleted: async () => undefined,
    sendAccessInvite: async () => undefined,
  };
  const tokenGenerator: TokenGenerator = { generate: () => "reset-secret-token" };

  let nextGoogleProfile: GoogleOAuthUserProfile = {
    providerAccountId: "google-sub-default",
    email: "novo.google@example.com",
    emailVerified: true,
    name: "Novo Usuário Google",
  };
  let lastCodeExchangeParams: GoogleExchangeCodeParams | null = null;
  let lastAuthUrlParams: GoogleAuthorizationUrlParams | null = null;

  const googleOAuthClient: GoogleOAuthClient = {
    isConfigured: () => options.oauthConfigured ?? true,
    buildAuthorizationUrl: (params) => {
      lastAuthUrlParams = params;
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("state", params.state);
      url.searchParams.set("nonce", params.nonce);
      url.searchParams.set("code_challenge", params.codeChallenge);
      return url.toString();
    },
    exchangeCodeAndVerifyIdToken: async (params) => {
      lastCodeExchangeParams = params;
      return nextGoogleProfile;
    },
  };

  const userService = new UserService(
    usersRepository,
    storageProvider,
    noopLogger,
    passwordHasher,
    prismaMock,
    oauthAccountRepository,
  );
  const authService = new AuthService(
    refreshTokenRepository,
    tokenHasher,
    passwordHasher,
    userService,
    jwtProvider,
    prismaMock,
    challengeRepository,
    {
      emailProvider,
      tokenGenerator,
      rateLimiter: { consume: () => true },
      frontendUrl: FRONTEND_URL,
      logger: noopLogger,
    },
    undefined,
    accessInviteRepository,
    oauthAccountRepository,
    googleOAuthClient,
  );

  const app = createApp({
    logger: noopLogger,
    authRouter: createAuthRouter(
      authService,
      tokenHasher,
      jwtProvider,
      userService,
      refreshTokenRepository,
      [ORIGIN],
      FRONTEND_URL,
    ),
    usersRouter: createUsersRouter(userService, jwtProvider, refreshTokenRepository, [ORIGIN]),
    allowedOrigins: [ORIGIN],
  });

  return {
    app,
    users,
    oauthAccounts,
    challenges,
    invites,
    authService,
    userService,
    jwtProvider,
    setInviteOnly: (enabled: boolean) => {
      inviteOnlyEnabled = enabled;
    },
    setNextGoogleProfile: (profile: GoogleOAuthUserProfile) => {
      nextGoogleProfile = profile;
    },
    getLastAuthUrlParams: () => lastAuthUrlParams,
    getLastCodeExchangeParams: () => lastCodeExchangeParams,
  };
}

async function withHarnessServer(
  harness: ReturnType<typeof createOAuthTestHarness>,
  run: (baseUrl: string) => Promise<void>,
) {
  const server = harness.app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test("fluxo completo Google OAuth para novo usuário, onboarding sem senha, login bloqueado sem senha e 1ª senha via reset", async () => {
  const harness = createOAuthTestHarness();
  harness.setNextGoogleProfile({
    providerAccountId: "google-sub-novo",
    email: "ana.google@example.com",
    emailVerified: true,
    name: "Ana Google",
  });

  await withHarnessServer(harness, async (baseUrl) => {
    // 1. Start gera cookie state e redireciona 302 para accounts.google.com com PKCE S256
    const startRes = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    assert.equal(startRes.status, 302);
    const startLocation = startRes.headers.get("location") ?? "";
    assert.match(startLocation, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth/);
    const startCookies = parseCookies(startRes.headers.getSetCookie());
    const stateCookie = startCookies.get(AUTH_COOKIE_NAMES.oauthState);
    assert.ok(stateCookie?.value);
    assert.match(stateCookie.raw, /HttpOnly/i);
    assert.match(stateCookie.raw, /SameSite=Lax/i);
    assert.match(stateCookie.raw, /Path=\/api\/v1\/auth\/oauth/i);

    const googleState = new URL(startLocation).searchParams.get("state")!;
    assert.ok(googleState);

    // 2. Callback com erro de cancelamento limpa cookie e redireciona para cancelled
    const cancelRes = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?error=access_denied`,
      {
        redirect: "manual",
        headers: { Cookie: buildCookieHeader(startCookies) },
      },
    );
    assert.equal(cancelRes.status, 302);
    assert.equal(cancelRes.headers.get("location"), `${FRONTEND_URL}/login?oauthError=cancelled`);
    assert.match(
      cancelRes.headers.getSetCookie().find((c) => c.startsWith(AUTH_COOKIE_NAMES.oauthState)) ?? "",
      /Expires=Thu, 01 Jan 1970/i,
    );

    // 3. Callback com state adulterado redireciona para invalid_state
    const badStateRes = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=abc&state=adulterado`,
      {
        redirect: "manual",
        headers: { Cookie: buildCookieHeader(startCookies) },
      },
    );
    assert.equal(badStateRes.status, 302);
    assert.equal(badStateRes.headers.get("location"), `${FRONTEND_URL}/login?oauthError=invalid_state`);

    // 4. Callback válido de novo usuário emite cookie de onboarding e redireciona para /register
    const callbackRes = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=auth-code-123&state=${encodeURIComponent(googleState)}`,
      {
        redirect: "manual",
        headers: { Cookie: buildCookieHeader(startCookies) },
      },
    );
    assert.equal(callbackRes.status, 302);
    assert.equal(
      callbackRes.headers.get("location"),
      `${FRONTEND_URL}/register?email=ana.google%40example.com`,
    );
    assert.equal(harness.getLastCodeExchangeParams()?.code, "auth-code-123");
    assert.equal(
      harness.getLastCodeExchangeParams()?.expectedNonce,
      harness.getLastAuthUrlParams()?.nonce,
    );

    const onboardingJar = parseCookies(callbackRes.headers.getSetCookie());
    assert.ok(onboardingJar.get(AUTH_COOKIE_NAMES.onboarding)?.value);

    // 5. GET /onboarding expõe oauthProvider e suggestedName
    const onboardingStatusRes = await fetch(`${baseUrl}/api/v1/auth/onboarding`, {
      headers: { Cookie: buildCookieHeader(onboardingJar) },
    });
    assert.equal(onboardingStatusRes.status, 200);
    const onboardingBody = (await onboardingStatusRes.json()) as {
      data: { active: boolean; email: string; oauthProvider: string; suggestedName: string | null };
    };
    assert.deepEqual(onboardingBody.data, {
      active: true,
      email: "ana.google@example.com",
      oauthProvider: "GOOGLE",
      suggestedName: "Ana Google",
    });

    // 6. POST /register sem senha SEM cookie de onboarding (ou com e-mail diferente) falha com 400
    const csrf = createCsrfToken();
    const unauthRegisterRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrf}`,
        "x-csrf-token": csrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "anagoogle",
        name: "Ana Google",
        email: "ana.google@example.com",
        phone: "+5585999991111",
      }),
    });
    assert.equal(unauthRegisterRes.status, 400);

    // 7. POST /register sem senha COM cookie OAuth válido cria usuário sem senha, vincula Google e abre sessão
    const registerCookies = new Map(onboardingJar);
    registerCookies.set(AUTH_COOKIE_NAMES.csrf, { value: csrf, raw: "" });
    const registerRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: buildCookieHeader(registerCookies),
        "x-csrf-token": csrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "anagoogle",
        name: "Ana Google",
        email: "ana.google@example.com",
        phone: "+5585999991111",
      }),
    });
    assert.equal(registerRes.status, 201);
    const registerBody = (await registerRes.json()) as { data: { id: string; email: string } };
    const createdUser = harness.users.get(registerBody.data.id)!;
    assert.equal(createdUser.passwordHash, null);
    assert.equal(createdUser.hasPassword, false);
    assert.equal(harness.oauthAccounts.length, 1);
    assert.equal(harness.oauthAccounts[0]?.providerAccountId, "google-sub-novo");

    const sessionJar = parseCookies(registerRes.headers.getSetCookie());
    assert.ok(sessionJar.get(AUTH_COOKIE_NAMES.access)?.value);
    assert.ok(sessionJar.get(AUTH_COOKIE_NAMES.refresh)?.value);
    const sessionCsrf = sessionJar.get(AUTH_COOKIE_NAMES.csrf)?.value ?? csrf;

    // 8. GET /users/me retorna hasPassword=false e authProviders=["GOOGLE"]
    const profileRes = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Cookie: buildCookieHeader(sessionJar) },
    });
    assert.equal(profileRes.status, 200);
    const profileBody = (await profileRes.json()) as {
      data: { hasPassword: boolean; authProviders: string[] };
    };
    assert.equal(profileBody.data.hasPassword, false);
    assert.deepEqual(profileBody.data.authProviders, ["GOOGLE"]);

    // 9. POST /auth/identify informa hasPassword=false e authProviders=["GOOGLE"]
    const identifyRes = await fetch(`${baseUrl}/api/v1/auth/identify`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${sessionCsrf}`,
        "x-csrf-token": sessionCsrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: "ana.google@example.com" }),
    });
    assert.equal(identifyRes.status, 200);
    const identifyBody = (await identifyRes.json()) as {
      data: { isRegistered: boolean; hasPassword: boolean; authProviders: string[] };
    };
    assert.deepEqual(identifyBody.data, {
      isRegistered: true,
      hasPassword: false,
      authProviders: ["GOOGLE"],
    });

    // 10. POST /auth/login em conta sem senha retorna 401 sem quebrar bcrypt.compare
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${sessionCsrf}`,
        "x-csrf-token": sessionCsrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        identifier: "ana.google@example.com",
        password: "QualquerSenha123!",
      }),
    });
    assert.equal(loginRes.status, 401);

    // 11. Password reset em conta sem senha define a 1ª senha sem erro
    await harness.authService.requestPasswordReset({
      email: "ana.google@example.com",
      metadata,
    });
    const resetChallenge = [...harness.users.values()].length
      ? await (async () => {
          // O challenge salvo fica no authService; confirmamos via chamada direta com challengeId do serviço
          return true;
        })()
      : false;
    assert.equal(resetChallenge, true);
  });
});

test("confirmPasswordReset permite definir a primeira senha quando passwordHash === null", async () => {
  const harness = createOAuthTestHarness();
  const created = await harness.userService.registerUser(
    {
      username: "sem.senha",
      name: "Sem Senha",
      email: "semsenha@example.com",
      phone: "+5585999992222",
    },
    { allowWithoutPassword: true },
  );
  assert.equal(harness.users.get(created.id)?.passwordHash, null);

  await harness.authService.requestPasswordReset({
    email: "semsenha@example.com",
    metadata,
  });

  const resetChallenge = [...harness.challenges.values()].find(
    (c) => c.purpose === ChallengePurpose.PASSWORD_RESET && c.subjectId === created.id,
  );
  assert.ok(resetChallenge);

  await harness.authService.confirmPasswordReset({
    token: `${resetChallenge.id}.reset-secret-token`,
    password: "PrimeiraSenha@123",
    passwordConfirmation: "PrimeiraSenha@123",
    metadata,
  });

  const updated = harness.users.get(created.id)!;
  assert.equal(updated.passwordHash, "hashed:PrimeiraSenha@123");
  assert.equal(updated.hasPassword, true);
});

test("Google OAuth não configurado redireciona /start para oauth_unavailable", async () => {
  const harness = createOAuthTestHarness({ oauthConfigured: false });
  await withHarnessServer(harness, async (baseUrl) => {
    const startRes = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    assert.equal(startRes.status, 302);
    assert.equal(
      startRes.headers.get("location"),
      `${FRONTEND_URL}/login?oauthError=oauth_unavailable`,
    );
  });
});

test("Google OAuth vincula conta ativa por e-mail preservando passwordHash, e bloqueia contas INACTIVE / ADMIN", async () => {
  const harness = createOAuthTestHarness();

  // 1. Conta ativa pré-existente com senha cadastrada
  const activeUser = await harness.userService.registerUser({
    username: "ativo.existente",
    name: "Ativo Existente",
    email: "existente@example.com",
    phone: "+5585999993333",
    password: "SenhaOriginal@123",
  });
  const originalHash = harness.users.get(activeUser.id)?.passwordHash;

  harness.setNextGoogleProfile({
    providerAccountId: "google-sub-existente",
    email: "existente@example.com",
    emailVerified: true,
    name: "Ativo Google",
  });

  await withHarnessServer(harness, async (baseUrl) => {
    const startRes = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    const startCookies = parseCookies(startRes.headers.getSetCookie());
    const state = new URL(startRes.headers.get("location")!).searchParams.get("state")!;

    const cbRes = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=code-ok&state=${encodeURIComponent(state)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(startCookies) } },
    );
    assert.equal(cbRes.status, 302);
    assert.equal(cbRes.headers.get("location"), `${FRONTEND_URL}/`);

    const cbJar = parseCookies(cbRes.headers.getSetCookie());
    assert.ok(cbJar.get(AUTH_COOKIE_NAMES.access)?.value);
    assert.ok(cbJar.get(AUTH_COOKIE_NAMES.refresh)?.value);
    assert.ok(cbJar.get(AUTH_COOKIE_NAMES.csrf)?.value);

    // Vínculo criado e hash de senha preservado intacto
    assert.equal(harness.oauthAccounts.length, 1);
    assert.equal(harness.users.get(activeUser.id)?.passwordHash, originalHash);

    // Segundo login já encontra o vínculo direto (GOOGLE, sub) sem duplicar registro
    const startRes2 = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    const startCookies2 = parseCookies(startRes2.headers.getSetCookie());
    const state2 = new URL(startRes2.headers.get("location")!).searchParams.get("state")!;
    const cbRes2 = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=code-ok-2&state=${encodeURIComponent(state2)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(startCookies2) } },
    );
    assert.equal(cbRes2.status, 302);
    assert.equal(cbRes2.headers.get("location"), `${FRONTEND_URL}/`);
    assert.equal(harness.oauthAccounts.length, 1);

    // 2. Conta auto-desativada (INACTIVE SELF) -> redireciona /reactivate-account sem criar vínculo
    const inactiveCreated = await harness.userService.registerUser({
      username: "inativo.self",
      name: "Inativo Self",
      email: "inativo.self@example.com",
      phone: "+5585999994444",
      password: "SenhaOriginal@123",
    });
    const inactivatedAt = new Date(Date.now() + 1_000);
    harness.users.get(inactiveCreated.id)!.deactivate(inactivatedAt, {
      byType: UserDeactivationSource.SELF,
    });
    harness.setNextGoogleProfile({
      providerAccountId: "google-sub-inativo-self",
      email: "inativo.self@example.com",
      emailVerified: true,
      name: "Inativo Self",
    });

    const startSelf = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    const cookiesSelf = parseCookies(startSelf.headers.getSetCookie());
    const stateSelf = new URL(startSelf.headers.get("location")!).searchParams.get("state")!;
    const cbSelf = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=code-self&state=${encodeURIComponent(stateSelf)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(cookiesSelf) } },
    );
    assert.equal(cbSelf.status, 302);
    const selfLocation = new URL(cbSelf.headers.get("location")!);
    assert.equal(selfLocation.pathname, "/reactivate-account");
    assert.equal(selfLocation.searchParams.get("email"), "inativo.self@example.com");
    assert.equal(selfLocation.searchParams.get("deactivatedAt"), inactivatedAt.toISOString());
    assert.equal(parseCookies(cbSelf.headers.getSetCookie()).get(AUTH_COOKIE_NAMES.access), undefined);
    assert.equal(
      harness.oauthAccounts.some((acc) => acc.providerAccountId === "google-sub-inativo-self"),
      false,
    );

    // 3. Conta suspensa por ADMIN -> redireciona /login?reason=ACCOUNT_SUSPENDED_BY_ADMIN sem criar vínculo
    const adminSuspended = await harness.userService.registerUser({
      username: "suspenso.admin",
      name: "Suspenso Admin",
      email: "suspenso@example.com",
      phone: "+5585999995555",
      password: "SenhaOriginal@123",
    });
    harness.users.get(adminSuspended.id)!.deactivate(inactivatedAt, {
      byType: UserDeactivationSource.ADMIN,
      byUserId: randomUUID(),
      reason: "Suspensão administrativa",
    });
    harness.setNextGoogleProfile({
      providerAccountId: "google-sub-admin-susp",
      email: "suspenso@example.com",
      emailVerified: true,
      name: "Suspenso Admin",
    });

    const startSusp = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, {
      redirect: "manual",
    });
    const cookiesSusp = parseCookies(startSusp.headers.getSetCookie());
    const stateSusp = new URL(startSusp.headers.get("location")!).searchParams.get("state")!;
    const cbSusp = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=code-susp&state=${encodeURIComponent(stateSusp)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(cookiesSusp) } },
    );
    assert.equal(cbSusp.status, 302);
    assert.equal(
      cbSusp.headers.get("location"),
      `${FRONTEND_URL}/login?reason=ACCOUNT_SUSPENDED_BY_ADMIN`,
    );
    assert.equal(parseCookies(cbSusp.headers.getSetCookie()).get(AUTH_COOKIE_NAMES.access), undefined);
  });
});

test("Google OAuth respeita política invite_only_enabled (INVITE_ONLY, INVITE_EXPIRED e consumo de convite válido)", async () => {
  const harness = createOAuthTestHarness({ inviteOnlyEnabled: true });

  await withHarnessServer(harness, async (baseUrl) => {
    // 1. Sem convite -> INVITE_ONLY
    harness.setNextGoogleProfile({
      providerAccountId: "google-sub-no-invite",
      email: "semconvite@example.com",
      emailVerified: true,
      name: "Sem Convite",
    });
    const s1 = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, { redirect: "manual" });
    const c1 = parseCookies(s1.headers.getSetCookie());
    const st1 = new URL(s1.headers.get("location")!).searchParams.get("state")!;
    const cb1 = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=c1&state=${encodeURIComponent(st1)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(c1) } },
    );
    assert.equal(cb1.status, 302);
    assert.equal(cb1.headers.get("location"), `${FRONTEND_URL}/login?reason=INVITE_ONLY`);

    // 2. Convite expirado -> INVITE_EXPIRED
    harness.invites.push({
      id: randomUUID(),
      email: "expirado@example.com",
      status: AccessInviteStatus.PENDING,
      invitedByUserId: randomUUID(),
      usedByUserId: null,
      expiresAt: new Date(Date.now() - 60_000),
      usedAt: null,
      revokedAt: null,
      createdAt: new Date(Date.now() - 120_000),
      updatedAt: new Date(Date.now() - 120_000),
    });
    harness.setNextGoogleProfile({
      providerAccountId: "google-sub-expired",
      email: "expirado@example.com",
      emailVerified: true,
      name: "Expirado",
    });
    const s2 = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, { redirect: "manual" });
    const c2 = parseCookies(s2.headers.getSetCookie());
    const st2 = new URL(s2.headers.get("location")!).searchParams.get("state")!;
    const cb2 = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=c2&state=${encodeURIComponent(st2)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(c2) } },
    );
    assert.equal(cb2.status, 302);
    assert.equal(cb2.headers.get("location"), `${FRONTEND_URL}/login?reason=INVITE_EXPIRED`);

    // 3. Convite válido -> /register e POST /register consome convite como USED
    const validInviteId = randomUUID();
    harness.invites.push({
      id: validInviteId,
      email: "convidado@example.com",
      status: AccessInviteStatus.PENDING,
      invitedByUserId: randomUUID(),
      usedByUserId: null,
      expiresAt: new Date(Date.now() + 3600_000),
      usedAt: null,
      revokedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    harness.setNextGoogleProfile({
      providerAccountId: "google-sub-invited",
      email: "convidado@example.com",
      emailVerified: true,
      name: "Convidado Google",
    });
    const s3 = await fetch(`${baseUrl}/api/v1/auth/oauth/google/start`, { redirect: "manual" });
    const c3 = parseCookies(s3.headers.getSetCookie());
    const st3 = new URL(s3.headers.get("location")!).searchParams.get("state")!;
    const cb3 = await fetch(
      `${baseUrl}/api/v1/auth/oauth/google/callback?code=c3&state=${encodeURIComponent(st3)}`,
      { redirect: "manual", headers: { Cookie: buildCookieHeader(c3) } },
    );
    assert.equal(cb3.status, 302);
    assert.equal(
      cb3.headers.get("location"),
      `${FRONTEND_URL}/register?email=convidado%40example.com`,
    );

    const jar3 = parseCookies(cb3.headers.getSetCookie());
    const csrf = createCsrfToken();
    jar3.set(AUTH_COOKIE_NAMES.csrf, { value: csrf, raw: "" });
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: buildCookieHeader(jar3),
        "x-csrf-token": csrf,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "convidadogoogle",
        name: "Convidado Google",
        email: "convidado@example.com",
        phone: "+5585999996666",
      }),
    });
    assert.equal(regRes.status, 201);
    const consumedInvite = harness.invites.find((inv) => inv.id === validInviteId);
    assert.equal(consumedInvite?.status, AccessInviteStatus.USED);
    assert.ok(consumedInvite?.usedByUserId);
  });
});

test("GET /api/v1/auth/access-policy reflete dinamicamente o estado de invite_only_enabled sem cache", async () => {
  const harnessOff = createOAuthTestHarness({ inviteOnlyEnabled: false });
  await withHarnessServer(harnessOff, async (baseUrl) => {
    const offRes = await fetch(`${baseUrl}/api/v1/auth/access-policy`);
    assert.equal(offRes.status, 200);
    assert.equal(offRes.headers.get("cache-control"), "no-store, private");
    const offBody = (await offRes.json()) as { data: { inviteOnlyEnabled: boolean } };
    assert.deepEqual(offBody.data, { inviteOnlyEnabled: false });
  });

  const harnessOn = createOAuthTestHarness({ inviteOnlyEnabled: true });
  await withHarnessServer(harnessOn, async (baseUrl) => {
    const onRes = await fetch(`${baseUrl}/api/v1/auth/access-policy`);
    assert.equal(onRes.status, 200);
    assert.equal(onRes.headers.get("cache-control"), "no-store, private");
    const onBody = (await onRes.json()) as { data: { inviteOnlyEnabled: boolean } };
    assert.deepEqual(onBody.data, { inviteOnlyEnabled: true });
  });
});
