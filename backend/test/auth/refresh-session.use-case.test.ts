import assert from "node:assert/strict";
import test from "node:test";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import type {
  JwtProvider,
  TokenHasher,
  VerifiedToken,
} from "../../src/modules/auth/application/contracts/auth.contracts.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { RefreshToken } from "../../src/modules/auth/domain/entities/refresh-token.entity.js";
import type { RefreshTokenProps } from "../../src/modules/auth/domain/interfaces/auth.interfaces.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { AppError, ErrorCode } from "../../src/shared/presentation/http/app-error.js";
import { Sha256TokenHasher } from "../../src/modules/auth/infrastructure/security/sha256-token.hasher.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

const rawRefreshToken = "signed-refresh-token";
const verifiedRefresh: VerifiedToken = {
  userId: "user-1",
  sessionId: "session-1",
  tokenId: "token-1",
  type: "refresh",
  issuer: "minha-carteira-api",
  issuedAt: new Date("2026-01-01T00:00:00.000Z"),
  expiresAt: new Date("2026-01-06T00:00:00.000Z"),
};

function session(overrides: Partial<RefreshTokenProps> = {}): RefreshToken {
  return new RefreshToken({
    id: "session-1",
    userId: "user-1",
    tokenHash: "stored-hash",
    issuedAt: verifiedRefresh.issuedAt,
    expiresAt: verifiedRefresh.expiresAt,
    lastUsedAt: null,
    revokedAt: null,
    userAgent: null,
    ipAddress: null,
    revokeReason: null,
    createdAt: verifiedRefresh.issuedAt,
    updatedAt: verifiedRefresh.issuedAt,
    ...overrides,
  });
}

function setup(options: {
  verified?: VerifiedToken;
  currentSession?: RefreshToken | null;
  hashMatches?: boolean;
  activeUser?: { id: string; status: "ACTIVE" | "INACTIVE" } | null;
  verifyError?: Error;
} = {}) {
  const calls: string[] = [];
  let registeredUse: { id: string; at: Date } | undefined;
  const jwtProvider: JwtProvider = {
    async signAccessToken(input) {
      calls.push("signAccessToken");
      assert.deepEqual(input, { userId: "user-1", sessionId: "session-1" });
      return "new-access-token";
    },
    async signRefreshToken() { throw new Error("O refresh token não deve ser rotacionado."); },
    async signOnboardingToken() { throw new Error("Não esperado."); },
    async verifyAccessToken() { throw new Error("Não esperado."); },
    async verifyRefreshToken(token) {
      calls.push("verifyRefreshToken");
      assert.equal(token, rawRefreshToken);
      if (options.verifyError) throw options.verifyError;
      return options.verified ?? verifiedRefresh;
    },
    async verifyOnboardingToken() { throw new Error("Não esperado."); },
  };
  const refreshTokenRepository: IRefreshTokenRepository = {
    async save() { throw new Error("Não esperado."); },
    async findActiveById(id, at) {
      calls.push("findActiveById");
      assert.equal(id, "session-1");
      assert.ok(at instanceof Date);
      return options.currentSession === undefined ? session() : options.currentSession;
    },
    async registerUse(id, at) {
      calls.push("registerUse");
      registeredUse = { id, at };
    },
    async revoke() { throw new Error("Não esperado."); },
    async revokeAllFromUser() { throw new Error("Não esperado."); },
  };
  const userService = {
    async findActiveUserById(id: string) {
      calls.push("findActiveUserById");
      assert.equal(id, "user-1");
      return options.activeUser === undefined
        ? { id: "user-1", role: UserRoles.USER, capabilities: [], status: UserStatus.ACTIVE }
        : options.activeUser === null ? null : {
          id: options.activeUser.id,
          role: UserRoles.USER,
          capabilities: [],
          status: options.activeUser.status === "ACTIVE" ? UserStatus.ACTIVE : UserStatus.INACTIVE,
        };
    },
  } as unknown as UserService;
  const tokenHasher: TokenHasher = {
    async hash() { return "stored-hash"; },
    async matches(token, expectedHash) {
      calls.push("matches");
      assert.equal(token, rawRefreshToken);
      assert.equal(expectedHash, "stored-hash");
      return options.hashMatches ?? true;
    },
  };
  return {
    service: new AuthService(
      refreshTokenRepository,
      tokenHasher,
      { hash: async () => "", compare: async () => false },
      userService,
      jwtProvider,
      {} as PrismaClient,
      {} as IChallengeRepository,
    ),
    calls,
    get registeredUse() { return registeredUse; },
  };
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof AppError && error.status === 401
    && error.code === ErrorCode.UNAUTHORIZED && error.message === "Token inválido ou expirado.";
}

test("emite access token, registra uso e mantém refresh sem rotação", async () => {
  const fixture = setup();
  const result = await fixture.service.refresh({ refreshToken: rawRefreshToken });

  assert.deepEqual(result, { accessToken: "new-access-token" });
  assert.deepEqual(fixture.calls, ["verifyRefreshToken", "findActiveById", "matches", "findActiveUserById", "signAccessToken", "registerUse"]);
  assert.equal(fixture.registeredUse?.id, "session-1");
  assert.ok(fixture.registeredUse?.at instanceof Date);
  assert.equal("refreshToken" in result, false);
});

test("rejeita sessão ausente, dono divergente, hash divergente e usuário inativo", async () => {
  await assert.rejects(setup({ currentSession: null }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
  await assert.rejects(setup({ currentSession: session({ userId: "user-2" }) }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
  await assert.rejects(setup({ hashMatches: false }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
  await assert.rejects(setup({ activeUser: null }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
  await assert.rejects(setup({ activeUser: { id: "user-1", status: "INACTIVE" } }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
});

test("rejeita token de tipo divergente e entrada vazia", async () => {
  await assert.rejects(setup({ verified: { ...verifiedRefresh, type: "access" } }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
  await assert.rejects(setup().service.refresh({ refreshToken: " " }), isUnauthorized);
});

test("traduz token expirado ou inválido para erro genérico de autenticação", async () => {
  await assert.rejects(setup({
    verifyError: new AppError({
      status: 401, code: ErrorCode.UNAUTHORIZED, message: "Token inválido ou expirado.",
    }),
  }).service.refresh({ refreshToken: rawRefreshToken }), isUnauthorized);
});

test("hasheia tokens e compara hashes com formato validado", async () => {
  const hasher = new Sha256TokenHasher();
  const hash = await hasher.hash(rawRefreshToken);

  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(await hasher.matches(rawRefreshToken, hash), true);
  assert.equal(await hasher.matches("outro-token", hash), false);
  assert.equal(await hasher.matches(rawRefreshToken, "hash-invalido"), false);
});
