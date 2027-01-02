import assert from "node:assert/strict";
import test from "node:test";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import { AppError } from "../../src/shared/presentation/http/app-error.js";
import type {
  JwtProvider,
  TokenHasher,
} from "../../src/modules/auth/application/contracts/auth.contracts.js";
import type { Challenge } from "../../src/modules/auth/domain/entities/challenge.entity.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { InMemoryPasswordResetRateLimiter } from "../../src/modules/auth/infrastructure/security/in-memory-password-reset-rate-limiter.js";
import type { AuthUser, AuthUserCredentials } from "../../src/modules/users/index.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import { UserRoles, UserStatus } from "../../src/modules/users/domain/enums/users.enums.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import type { PasswordHasher } from "../../src/shared/application/security/password-hasher.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";

const rawPassword = "  senha com espaços  ";
const activeUser: AuthUser = {
  id: "user-1",
  role: UserRoles.USER,
  capabilities: [],
  status: UserStatus.ACTIVE,
};
const activeCredentials: AuthUserCredentials = {
  id: "user-1",
  email: "ana@example.com",
  passwordHash: "bcrypt-password-hash",
  status: UserStatus.ACTIVE,
};

function setup(options: {
  credentials?: AuthUserCredentials | null;
  passwordMatches?: boolean;
  user?: AuthUser | null;
} = {}) {
  const calls: Array<{ method: string; input?: unknown }> = [];
  const savedChallenges: Challenge[] = [];
  const sentEmails: Array<{ email: string; code: string; expiresInMinutes: number }> = [];

  const userService = {
    async findCredentialsByIdentifier(identifier: string) {
      calls.push({ method: "findCredentialsByIdentifier", input: identifier });
      return options.credentials === undefined ? activeCredentials : options.credentials;
    },
    async findActiveUserById(userId: string) {
      calls.push({ method: "findActiveUserById", input: userId });
      return options.user === undefined ? activeUser : options.user;
    },
  } as unknown as UserService;

  const passwordHasher: PasswordHasher = {
    async hash() { throw new Error("Não esperado."); },
    async compare(password, passwordHash) {
      calls.push({ method: "compare", input: { password, passwordHash } });
      assert.equal(password, rawPassword);
      assert.equal(passwordHash, "bcrypt-password-hash");
      return options.passwordMatches ?? true;
    },
  };

  const jwtProvider: JwtProvider = {
    async signAccessToken() { throw new Error("Não esperado."); },
    async signRefreshToken() { throw new Error("Não esperado."); },
    async signOnboardingToken() { throw new Error("Não esperado."); },
    async verifyAccessToken() { throw new Error("Não esperado."); },
    async verifyRefreshToken() { throw new Error("Não esperado."); },
    async verifyOnboardingToken() { throw new Error("Não esperado."); },
  };

  const tokenHasher: TokenHasher = {
    async hash(token) {
      calls.push({ method: "hash", input: token });
      return `sha256:${token}`;
    },
    async matches() { throw new Error("Não esperado."); },
  };

  const refreshTokenRepository: IRefreshTokenRepository = {
    async save() { throw new Error("Não esperado."); },
    async findActiveById() { throw new Error("Não esperado."); },
    async registerUse() { throw new Error("Não esperado."); },
    async revoke() { throw new Error("Não esperado."); },
    async revokeAllFromUser() { throw new Error("Não esperado."); },
  };

  const challengeRepository: IChallengeRepository = {
    async save(challenge) { savedChallenges.push(challenge); },
    async findById() { return null; },
    async findLatestByPurposeAndEmail() { return null; },
    async countByPurposeAndEmailSince() { return 0; },
    async invalidateOpenByPurposeAndEmail() { return 0; },
    async registerInvalidAttempt() { return false; },
    async completeIfUsable() { return false; },
    async registerInvalidAttemptForPurpose() { return false; },
    async completeIfUsableForPurpose() { return false; },
    async markFailed() { return undefined; },
  };

  const prismaTransaction = {
    $executeRaw: async () => 1,
    challenge: {
      findFirst: async () => null,
      count: async () => 0,
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }: { data: unknown }) => {
        savedChallenges.push(data as Challenge);
        return data;
      },
    },
  } as unknown as Prisma.TransactionClient;

  const prisma = {
    $transaction: async <T>(operation: (client: Prisma.TransactionClient) => Promise<T>) => operation(prismaTransaction),
  } as unknown as PrismaClient;

  return {
    service: new AuthService(
      refreshTokenRepository,
      tokenHasher,
      passwordHasher,
      userService,
      jwtProvider,
      prisma,
      challengeRepository,
      {
        emailProvider: {
          sendPasswordReset: async () => undefined,
          sendPasswordChanged: async () => undefined,
          sendAccountReactivation: async () => undefined,
          sendMfaCode: async (input) => { sentEmails.push(input); },
          sendFriendRequest: async () => undefined,
          sendAccountDeleted: async () => undefined,
          sendAccessInvite: async () => undefined,
        },
        tokenGenerator: { generate: () => "unused" },
        rateLimiter: new InMemoryPasswordResetRateLimiter(),
        frontendUrl: "https://carteira.example",
        logger: noopLogger,
      },
    ),
    calls,
    savedChallenges,
    sentEmails,
  };
}

async function unauthorizedSnapshot(promise: Promise<unknown>): Promise<{ name: string; message: string }> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof AppError);
    return { name: error.name, message: error.message };
  }
  assert.fail("Era esperado que o login fosse rejeitado.");
}

test("autentica por e-mail normalizado, preserva a senha sem trim e emite desafio MFA", async () => {
  const fixture = setup();
  const result = await fixture.service.login({ identifier: "  ANA@EXAMPLE.COM  ", password: rawPassword });

  assert.equal(fixture.calls[0]?.method, "findCredentialsByIdentifier");
  assert.equal(fixture.calls[0]?.input, "ana@example.com");
  assert.deepEqual(fixture.calls[1], {
    method: "compare",
    input: { password: rawPassword, passwordHash: activeCredentials.passwordHash },
  });
  assert.equal(result.sent, true);
  assert.ok(result.challengeId.length > 0);
  assert.ok(result.nextAttemptAt instanceof Date);
  assert.equal(fixture.savedChallenges.length, 1);
  assert.equal(fixture.sentEmails.length, 1);
  assert.equal(fixture.sentEmails[0]?.email, "ana@example.com");
});

test("autentica por username normalizado sem interpretar @", async () => {
  const fixture = setup();
  await fixture.service.login({ identifier: "  MinhaConta  ", password: rawPassword });
  assert.equal(fixture.calls[0]?.input, "minhaconta");
});

test("usuário ausente, conta sem senha, senha incorreta e usuário inativo têm o mesmo erro público", async () => {
  const missingUser = setup({ credentials: null });
  const passwordlessUser = setup({ credentials: { ...activeCredentials, passwordHash: null } });
  const wrongPassword = setup({ passwordMatches: false });
  const inactiveUser = setup({ credentials: { ...activeCredentials, status: UserStatus.INACTIVE } });
  const deactivatedDuringLogin = setup({ user: null });

  const errors = await Promise.all([
    unauthorizedSnapshot(missingUser.service.login({ identifier: "unknown", password: rawPassword })),
    unauthorizedSnapshot(passwordlessUser.service.login({ identifier: "ana@example.com", password: rawPassword })),
    unauthorizedSnapshot(wrongPassword.service.login({ identifier: "ana@example.com", password: rawPassword })),
    unauthorizedSnapshot(inactiveUser.service.login({ identifier: "ana@example.com", password: rawPassword })),
    unauthorizedSnapshot(deactivatedDuringLogin.service.login({ identifier: "ana@example.com", password: rawPassword })),
  ]);

  assert.deepEqual(errors, Array.from({ length: errors.length }, () => ({
    name: "AppError",
    message: "E-mail, nome de usuário ou senha inválidos.",
  })));
  assert.equal(missingUser.savedChallenges.length, 0);
  assert.equal(passwordlessUser.savedChallenges.length, 0);
  assert.equal(wrongPassword.savedChallenges.length, 0);
  assert.equal(inactiveUser.savedChallenges.length, 0);
  assert.equal(deactivatedDuringLogin.savedChallenges.length, 0);
  assert.equal(inactiveUser.calls.some((call) => call.method === "compare"), true);
});

test("rejeita identificador vazio com a mesma resposta genérica", async () => {
  const fixture = setup();
  const error = await unauthorizedSnapshot(fixture.service.login({ identifier: " ", password: rawPassword }));

  assert.deepEqual(error, {
    name: "AppError",
    message: "E-mail, nome de usuário ou senha inválidos.",
  });
  assert.equal(fixture.calls.length, 0);
});
