import assert from "node:assert/strict";
import test from "node:test";
import { AuthService } from "../../src/modules/auth/application/services/auth.service.js";
import type { IChallengeRepository } from "../../src/modules/auth/domain/interfaces/challenge-repository.interface.js";
import type { IRefreshTokenRepository } from "../../src/modules/auth/domain/interfaces/refresh-tokens-repository.interface.js";
import { RefreshTokenRevokeReason } from "../../src/modules/auth/domain/enums/auth.enums.js";
import type { UserService } from "../../src/modules/users/application/services/users.service.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

const noopJwtProvider = {
  signAccessToken: async () => "",
  signRefreshToken: async () => "",
  signOnboardingToken: async () => "",
  verifyAccessToken: async () => { throw new Error("Não esperado."); },
  verifyRefreshToken: async () => { throw new Error("Não esperado."); },
  verifyOnboardingToken: async () => { throw new Error("Não esperado."); },
};

const noopChallengeRepository = {} as IChallengeRepository;
const noopUserService = {} as UserService;

function setup() {
  const calls: Array<{ id: string; at: Date; reason: RefreshTokenRevokeReason }> = [];
  const alreadyRevoked = new Set<string>();
  let effectiveRevocations = 0;
  const repository = {
    async save() { throw new Error("Não esperado."); },
    async findActiveById() { throw new Error("Não esperado."); },
    async registerUse() { throw new Error("Não esperado."); },
    async revoke(id: string, at: Date, reason: RefreshTokenRevokeReason) {
      calls.push({ id, at, reason });
      if (alreadyRevoked.has(id)) return;
      alreadyRevoked.add(id);
      effectiveRevocations += 1;
    },
    async revokeAllFromUser() { throw new Error("Não esperado."); },
  } as IRefreshTokenRepository;
  return {
    service: new AuthService(
      repository,
      { hash: async () => "", matches: async () => false },
      { hash: async () => "", compare: async () => false },
      noopUserService,
      noopJwtProvider,
      {} as PrismaClient,
      noopChallengeRepository,
    ),
    calls,
    alreadyRevoked,
    get effectiveRevocations() { return effectiveRevocations; },
  };
}

test("revoga a sessão atual com motivo LOGOUT e timestamp válido", async () => {
  const fixture = setup();
  await fixture.service.logout({ sessionId: "session-1" });

  assert.equal(fixture.calls.length, 1);
  assert.equal(fixture.calls[0]?.id, "session-1");
  assert.equal(fixture.calls[0]?.reason, RefreshTokenRevokeReason.LOGOUT);
  assert.ok(fixture.calls[0]?.at instanceof Date);
  assert.equal(fixture.alreadyRevoked.has("session-1"), true);
  assert.equal(fixture.effectiveRevocations, 1);
});

test("logout repetido e sessão ausente permanecem idempotentes", async () => {
  const fixture = setup();
  await fixture.service.logout({ sessionId: "session-1" });
  await fixture.service.logout({ sessionId: "session-1" });
  await fixture.service.logout({ sessionId: null });
  await fixture.service.logout({ sessionId: " " });

  assert.equal(fixture.calls.length, 2);
  assert.equal(fixture.effectiveRevocations, 1);
});

test("propaga falhas de persistência para que a camada HTTP não confirme falso sucesso", async () => {
  const expectedError = new Error("Falha de persistência.");
  const repository = {
    async revoke() { throw expectedError; },
  } as Pick<IRefreshTokenRepository, "revoke"> as IRefreshTokenRepository;
  const service = new AuthService(
    repository,
    { hash: async () => "", matches: async () => false },
    { hash: async () => "", compare: async () => false },
    noopUserService,
    noopJwtProvider,
    {} as PrismaClient,
    noopChallengeRepository,
  );

  await assert.rejects(service.logout({ sessionId: "session-1" }), (error) => error === expectedError);
});
