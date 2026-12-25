import assert from "node:assert/strict";
import test from "node:test";
import type { AppLogger } from "../../src/shared/application/logging/app-logger.js";
import { PurgeInactiveAccountsService } from "../../src/modules/users/application/services/purge-inactive-accounts.service.js";
import { InactiveAccountsPurgeScheduler } from "../../src/modules/users/infrastructure/schedulers/inactive-accounts-purge.scheduler.js";
import type {
  IInactiveAccountPurgeRepository,
  InactiveAccountPurgeCandidate,
  UserStoredFileKey,
} from "../../src/modules/users/domain/interfaces/inactive-account-purge.repository.interface.js";

const noopLogger: AppLogger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
  close: async () => {},
};

test("exclui contas inativas (>30 dias), transfere grupos, apaga R2 e envia e-mail", async () => {
  const candidates: InactiveAccountPurgeCandidate[] = [
    { id: "u1", email: "ana@example.com", name: "Ana", inactivatedAt: new Date("2026-10-01T12:00:00Z") },
    { id: "u2", email: "bruno@example.com", name: "Bruno", inactivatedAt: new Date("2026-10-02T12:00:00Z") },
  ];
  const deletedUserIds: string[] = [];
  const deletedStorageKeys: string[] = [];
  const sentEmails: Array<{ email: string; name: string }> = [];

  const repo: IInactiveAccountPurgeRepository = {
    async findInactiveUsersBatch({ excludeUserIds, limit }) {
      return candidates
        .filter((c) => !deletedUserIds.includes(c.id) && !excludeUserIds.includes(c.id))
        .slice(0, limit);
    },
    async listUserStoredFiles(userId): Promise<UserStoredFileKey[]> {
      return userId === "u1" ? [{ id: "f1", storageKey: "users/u1/avatar.png" }] : [];
    },
    async purgeUserAccount(userId) {
      deletedUserIds.push(userId);
      return { transferredGroupsCount: userId === "u1" ? 1 : 0 };
    },
  };

  const storage = {
    async delete(key: string) {
      deletedStorageKeys.push(key);
    },
  };

  const emailProvider = {
    async sendAccountDeleted(input: { email: string; name: string }) {
      sentEmails.push(input);
    },
  };

  const service = new PurgeInactiveAccountsService(repo, storage, emailProvider, noopLogger);
  const summary = await service.purgeExpiredAccounts(new Date("2026-12-01T15:00:00Z"));

  assert.equal(summary.deletedCount, 2);
  assert.equal(summary.deferredCount, 0);
  assert.equal(summary.transferredGroupsCount, 1);
  assert.deepEqual(deletedStorageKeys, ["users/u1/avatar.png"]);
  assert.deepEqual(deletedUserIds, ["u1", "u2"]);
  assert.equal(sentEmails.length, 2);
});

test("adia exclusão do usuário para o próximo ciclo quando falha a remoção no R2", async () => {
  const candidates: InactiveAccountPurgeCandidate[] = [
    { id: "u-fail", email: "fail@example.com", name: "Fail", inactivatedAt: new Date("2026-10-01T12:00:00Z") },
  ];
  const deletedUserIds: string[] = [];
  const sentEmails: string[] = [];

  const repo: IInactiveAccountPurgeRepository = {
    async findInactiveUsersBatch({ excludeUserIds, limit }) {
      return candidates
        .filter((c) => !deletedUserIds.includes(c.id) && !excludeUserIds.includes(c.id))
        .slice(0, limit);
    },
    async listUserStoredFiles() {
      return [{ id: "f1", storageKey: "users/u-fail/avatar.png" }];
    },
    async purgeUserAccount(userId) {
      deletedUserIds.push(userId);
      return { transferredGroupsCount: 0 };
    },
  };

  const service = new PurgeInactiveAccountsService(
    repo,
    {
      async delete() {
        throw new Error("R2 indisponível");
      },
    },
    {
      async sendAccountDeleted(input) {
        sentEmails.push(input.email);
      },
    },
    noopLogger,
  );

  const summary = await service.purgeExpiredAccounts(new Date("2026-12-01T15:00:00Z"));
  assert.equal(summary.deferredCount, 1);
  assert.equal(summary.deletedCount, 0);
  assert.equal(deletedUserIds.length, 0);
  assert.equal(sentEmails.length, 0);
});

test("scheduler executa apenas nos dias 1 e 16 às 12h (America/Sao_Paulo) e evita duplicidade no mesmo dia", async () => {
  let runs = 0;
  const scheduler = new InactiveAccountsPurgeScheduler(
    {
      async purgeExpiredAccounts() {
        runs += 1;
        return {
          cutoffDate: "",
          processedCount: 0,
          deletedCount: 0,
          deferredCount: 0,
          failedCount: 0,
          transferredGroupsCount: 0,
          emailFailedCount: 0,
        };
      },
    },
    noopLogger,
  );

  // 12:10 BRT = 15:10 UTC no dia 1
  const dueDay1 = new Date("2026-12-01T15:10:00Z");
  assert.equal(await scheduler.runIfDue(dueDay1), true);
  assert.equal(await scheduler.runIfDue(new Date("2026-12-01T15:25:00Z")), false);

  // Outro dia (dia 2 às 12h BRT)
  assert.equal(await scheduler.runIfDue(new Date("2026-12-02T15:10:00Z")), false);

  // Dia 16 às 12h BRT = 15:10 UTC
  assert.equal(await scheduler.runIfDue(new Date("2026-12-16T15:10:00Z")), true);
  assert.equal(runs, 2);
});
