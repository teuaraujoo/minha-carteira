import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { Express, NextFunction, Request, Response } from "express";
import { Router } from "express";
import { createApp } from "../../src/app/app.js";
import type { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { JsonWebTokenProvider } from "../../src/modules/auth/infrastructure/security/jsonwebtoken.provider.js";
import { Sha256TokenHasher } from "../../src/modules/auth/infrastructure/security/sha256-token.hasher.js";
import { createAuthenticationMiddleware } from "../../src/modules/auth/presentation/middlewares/authentication.middleware.js";
import { createRequireAdminMiddleware } from "../../src/modules/auth/presentation/middlewares/require-admin.middleware.js";
import { createAuthRouter } from "../../src/modules/auth/presentation/routes/auth.routes.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";

const ORIGIN = "https://carteira.example";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";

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

test("createRequireAdminMiddleware libera ADMIN e bloqueia USER ou contexto ausente com 403", () => {
  const requireAdmin = createRequireAdminMiddleware();

  let adminErr: unknown = Symbol("unset");
  requireAdmin(
    { auth: { userId: USER_ID, sessionId: SESSION_ID, role: UserRoles.ADMIN } } as unknown as Request,
    {} as Response,
    ((err?: unknown) => {
      adminErr = err;
    }) as NextFunction,
  );
  assert.equal(adminErr, undefined);

  for (const auth of [
    { userId: USER_ID, sessionId: SESSION_ID, role: UserRoles.USER },
    undefined,
  ]) {
    let err: unknown;
    requireAdmin(
      { auth } as unknown as Request,
      {} as Response,
      ((received?: unknown) => {
        err = received;
      }) as NextFunction,
    );
    assert.ok(err instanceof AppError);
    assert.equal(err.status, 403);
    assert.equal(err.code, ErrorCode.FORBIDDEN);
  }
});

test("authentication middleware injeta role em request.auth e GET /api/v1/auth/me retorna role", async () => {
  const jwtProvider = new JsonWebTokenProvider("segredo-admin-auth-test", "minha-carteira-api");
  const accessToken = await jwtProvider.signAccessToken({ userId: USER_ID, sessionId: SESSION_ID });

  let currentRole = UserRoles.ADMIN;
  const userService = {
    findActiveUserById: async (id: string) =>
      id === USER_ID
        ? { id: USER_ID, role: currentRole, capabilities: [], status: UserStatus.ACTIVE }
        : null,
  } as unknown as UserService;

  const refreshTokenRepository: IRefreshTokenRepository = {
    save: async () => undefined,
    findActiveById: async (id) =>
      id === SESSION_ID ? ({ id: SESSION_ID, userId: USER_ID } as never) : null,
    registerUse: async () => undefined,
    revoke: async () => undefined,
    revokeAllFromUser: async () => undefined,
  };

  const authMiddleware = createAuthenticationMiddleware(
    { jwtProvider, refreshTokenRepository, userService },
    (req) => req.cookies?.[AUTH_COOKIE_NAMES.access],
  );
  const request = { cookies: { [AUTH_COOKIE_NAMES.access]: accessToken } } as unknown as Request;
  let middlewareErr: unknown = Symbol("unset");
  await authMiddleware(
    request,
    {} as Response,
    ((err?: unknown) => {
      middlewareErr = err;
    }) as NextFunction,
  );
  assert.equal(middlewareErr, undefined);
  assert.deepEqual(request.auth, {
    userId: USER_ID,
    sessionId: SESSION_ID,
    role: UserRoles.ADMIN,
  });

  currentRole = UserRoles.USER;
  const authRouter = createAuthRouter(
    {} as AuthService,
    new Sha256TokenHasher(),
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
    const userMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAMES.access}=${accessToken}` },
    });
    assert.equal(userMe.status, 200);
    assert.deepEqual(await userMe.json(), {
      data: { userId: USER_ID, sessionId: SESSION_ID, role: UserRoles.USER },
    });

    currentRole = UserRoles.ADMIN;
    const adminMe = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAMES.access}=${accessToken}` },
    });
    assert.equal(adminMe.status, 200);
    assert.deepEqual(await adminMe.json(), {
      data: { userId: USER_ID, sessionId: SESSION_ID, role: UserRoles.ADMIN },
    });
  });
});
