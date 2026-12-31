import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import type { Express } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { createApp } from "../../src/app/app.js";
import type {
  JwtProvider,
  PasswordResetRateLimiter,
  TokenGenerator,
  TokenHasher,
} from "../../src/modules/auth/application/contracts/auth.contracts.js";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { Sha256TokenHasher } from "../../src/modules/auth/infrastructure/security/sha256-token.hasher.js";
import { createCsrfToken } from "../../src/modules/auth/presentation/middlewares/csrf.middleware.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import type { StorageOperations } from "../../src/modules/storage/domain/interfaces/storage.interfaces.js";
import { UserService } from "../../src/modules/users/application/services/users.service.js";
import { User } from "../../src/modules/users/domain/entities/users.entity.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { createUsersRouter } from "../../src/modules/users/presentation/routes/users.routes.js";
import type { EmailProvider } from "../../src/shared/application/contracts/email-provider.contract.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import type { PasswordHasher } from "../../src/shared/application/security/password-hasher.js";
import { createUsersRepositoryDouble } from "./users-repository.double.js";

const ORIGIN = "https://carteira.example";
const USER_ID = "123e4567-e89b-42d3-a456-426614174000";
const SESSION_ID = "223e4567-e89b-42d3-a456-426614174000";

function readSetCookies(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof withGetSetCookie.getSetCookie === "function") {
    return withGetSetCookie.getSetCookie();
  }
  const combined = headers.get("set-cookie");
  return combined ? [combined] : [];
}

async function withServer(app: Express, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server: Server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  try {
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("POST /api/v1/users/me/deactivate retorna 204 e limpa todos os cookies de autenticação", async () => {
  let currentStatus: "ACTIVE" | "INACTIVE" = "ACTIVE";
  const transaction = {
    $queryRaw: async () => [{ status: currentStatus }],
    user: {
      updateMany: async (input: { data: { status: "ACTIVE" | "INACTIVE" } }) => {
        currentStatus = input.data.status;
        return { count: 1 };
      },
    },
    refreshToken: {
      updateMany: async () => ({ count: 1 }),
    },
  } as unknown as Prisma.TransactionClient;

  const prisma = {
    $transaction: async <T>(operation: (client: Prisma.TransactionClient) => Promise<T>) =>
      operation(transaction),
  } as unknown as PrismaClient;

  const activeUser = new User({
    id: USER_ID,
    username: "teco-user",
    name: "Teco User",
    email: "teco@example.com",
    phone: "+5585999999999",
    role: UserRoles.USER,
    passwordHash: "hash-secreto",
    capabilities: [],
    status: UserStatus.ACTIVE,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    inactivatedAt: null,
  });

  const userService = new UserService(
    createUsersRepositoryDouble({
      findActiveById: async (id) => (id === USER_ID && currentStatus === "ACTIVE" ? activeUser : null),
    }),
    {} as StorageOperations,
    noopLogger,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    prisma,
  );

  const jwtProvider = new JsonWebTokenProvider("segredo-lifecycle-users-test", "minha-carteira-api");
  const accessToken = await jwtProvider.signAccessToken({ userId: USER_ID, sessionId: SESSION_ID });
  const csrfToken = createCsrfToken();

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (id) =>
      id === SESSION_ID && currentStatus === "ACTIVE"
        ? ({ id: SESSION_ID, userId: USER_ID } as never)
        : null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const usersRouter = createUsersRouter(
    userService,
    jwtProvider,
    refreshTokenRepository,
    [ORIGIN],
  );

  const app = createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter,
    allowedOrigins: [ORIGIN],
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/users/me/deactivate`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        "x-csrf-token": csrfToken,
        Cookie: `${AUTH_COOKIE_NAMES.access}=${accessToken}; ${AUTH_COOKIE_NAMES.refresh}=refresh-old; ${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      },
    });

    assert.equal(response.status, 204);
    assert.equal(currentStatus, UserStatus.INACTIVE);

    const setCookies = readSetCookies(response.headers);
    for (const cookieName of Object.values(AUTH_COOKIE_NAMES)) {
      assert.ok(
        setCookies.some(
          (header) =>
            header.startsWith(`${cookieName}=;`) &&
            header.includes("Expires=Thu, 01 Jan 1970 00:00:00 GMT"),
        ),
        `Esperava expiração de cookie para ${cookieName}`,
      );
    }
  });
});

test("UserService.findAuthStatusByEmail propaga status e inactivatedAt sem expor dados sensíveis", async () => {
  const inactivatedAt = new Date("2026-12-24T21:00:00.000Z");
  const inactiveUser = new User({
    id: USER_ID,
    username: "teco-inativo",
    name: "Teco Inativo",
    email: "inativo@example.com",
    phone: "+5585999999999",
    role: UserRoles.USER,
    passwordHash: "hash-secreto",
    capabilities: [],
    status: UserStatus.INACTIVE,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: inactivatedAt,
    inactivatedAt,
  });

  const userService = new UserService(
    createUsersRepositoryDouble({
      findByEmail: async (email) => (email === "inativo@example.com" ? inactiveUser : null),
    }),
    {} as StorageOperations,
    noopLogger,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    {} as PrismaClient,
  );

  assert.deepEqual(await userService.findAuthStatusByEmail("INATIVO@example.com"), {
    id: USER_ID,
    email: "inativo@example.com",
    status: UserStatus.INACTIVE,
    inactivatedAt,
    deactivatedByType: null,
  });
  assert.equal(await userService.findAuthStatusByEmail("ausente@example.com"), null);
});

test("POST /api/v1/auth/identify expõe reason=ACCOUNT_INACTIVE e inactivatedAt em NODE_ENV=production sem relaxar outros erros", async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  t.after(() => {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });
  process.env.NODE_ENV = "production";

  const inactivatedAt = new Date("2026-12-24T21:00:00.000Z");
  const inactiveUser = new User({
    id: USER_ID,
    username: "usuario.inativo",
    name: "Usuário Inativo",
    email: "inativo@example.com",
    phone: "+5585999999999",
    role: UserRoles.USER,
    passwordHash: "hash-secreto",
    capabilities: [],
    status: UserStatus.INACTIVE,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: inactivatedAt,
    inactivatedAt,
  });

  const userService = new UserService(
    createUsersRepositoryDouble({
      findByEmail: async (email) => (email === "inativo@example.com" ? inactiveUser : null),
    }),
    {} as StorageOperations,
    noopLogger,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    {} as PrismaClient,
  );

  const jwtProvider = new JsonWebTokenProvider("segredo-identify-prod-test", "minha-carteira-api");
  const tokenHasher: TokenHasher = new Sha256TokenHasher();
  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async () => null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const authService = new AuthService(
    refreshTokenRepository,
    tokenHasher,
    { hash: async (v) => v, compare: async () => false } as PasswordHasher,
    userService,
    jwtProvider,
    {} as PrismaClient,
    {
      create: async () => undefined,
      findLatestActiveByEmail: async () => null,
      findById: async () => null,
      save: async () => undefined,
      expireActiveByTarget: async () => undefined,
    } as unknown as IChallengeRepository,
    {
      emailProvider: { send: async () => undefined } as unknown as EmailProvider,
      tokenGenerator: { generate: () => "token" } as TokenGenerator,
      rateLimiter: { consume: () => true } as PasswordResetRateLimiter,
      frontendUrl: ORIGIN,
      logger: noopLogger,
    },
  );

  const authRouter = createAuthRouter(
    authService,
    tokenHasher,
    jwtProvider,
    userService,
    refreshTokenRepository,
    [ORIGIN],
  );

  const app = createApp({
    logger: noopLogger,
    authRouter,
    usersRouter: Router(),
    allowedOrigins: [ORIGIN],
  });

  await withServer(app, async (baseUrl) => {
    const statusFound = await userService.findAuthStatusByEmail("INATIVO@example.com");
    assert.deepEqual(statusFound, {
      id: USER_ID,
      email: "inativo@example.com",
      status: UserStatus.INACTIVE,
      inactivatedAt,
      deactivatedByType: null,
    });
    assert.equal(await userService.findAuthStatusByEmail("ausente@example.com"), null);

    const csrfToken = createCsrfToken();

    const inactiveRes = await fetch(`${baseUrl}/api/v1/auth/identify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
        "x-csrf-token": csrfToken,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      },
      body: JSON.stringify({ email: "inativo@example.com" }),
    });

    assert.equal(inactiveRes.status, 403);
    const inactiveBody = (await inactiveRes.json()) as {
      status: number;
      code: string;
      message: string;
      details: { reason: string; inactivatedAt: string | null };
    };
    assert.deepEqual(inactiveBody, {
      status: 403,
      code: "FORBIDDEN",
      message: "Sua conta está inativa. Reative-a para continuar.",
      details: {
        reason: "ACCOUNT_INACTIVE",
        inactivatedAt: "2026-12-24T21:00:00.000Z",
      },
    });

    // Valida que outros erros em production continuam usando serializeError restritivo (sem code/details)
    const invalidRes = await fetch(`${baseUrl}/api/v1/auth/identify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
        "x-csrf-token": csrfToken,
        Cookie: `${AUTH_COOKIE_NAMES.csrf}=${csrfToken}`,
      },
      body: JSON.stringify({ email: "email-invalido" }),
    });
    assert.equal(invalidRes.status, 400);
    const invalidBody = (await invalidRes.json()) as Record<string, unknown>;
    assert.equal(invalidBody.code, undefined);
    assert.equal(invalidBody.details, undefined);
  });
});
