import assert from "node:assert/strict";
import test from "node:test";
import { InProcessBoundedDispatcher } from "../../src/modules/recurring-transactions/application/services/in-process-bounded.dispatcher.js";
import {
  ProcessDueRecurringTransactionsService,
  RECURRING_BATCH_SIZE,
} from "../../src/modules/recurring-transactions/application/services/process-due-recurring-transactions.service.js";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
  TransactionType,
} from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import type {
  DueRecurringRuleCursor,
  DueRecurringRuleRef,
  IRecurringProcessingRepository,
  ProcessRuleNowResult,
  ProcessSingleRuleResult,
} from "../../src/modules/recurring-transactions/domain/interfaces/recurring-processing.interfaces.js";
import {
  PrismaRecurringProcessingRepository,
  type PrismaRecurringProcessingClient,
} from "../../src/modules/recurring-transactions/infrastructure/repositories/prisma-recurring-processing.repository.js";
import type { NotificationsService } from "../../src/modules/notifications/application/services/notifications.service.js";
import { noopLogger, type AppLogger } from "../../src/shared/application/logging/app-logger.js";
import { AppError } from "../../src/shared/presentation/http/app-error.js";

test("InProcessBoundedDispatcher respeita o limite máximo de concorrência", async () => {
  const dispatcher = new InProcessBoundedDispatcher(5);
  const items = Array.from({ length: 14 }, (_, i) => i);
  let active = 0;
  let peak = 0;
  const processed: number[] = [];

  await dispatcher.dispatch(items, async (item) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    processed.push(item);
    active -= 1;
  });

  assert.equal(processed.length, 14);
  assert.ok(peak <= 5, `Pico de concorrência esperado <= 5, obtido ${peak}`);
  assert.ok(peak >= 2, "Esperado execução concorrente dentro do lote");
});

test("ProcessDueRecurringTransactionsService pagina por cursor em lotes de 100 e tolera falhas parciais", async () => {
  const firstBatch: DueRecurringRuleRef[] = Array.from({ length: RECURRING_BATCH_SIZE }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    userId: "user-1",
    nextRunDate: "2026-12-20",
  }));
  const secondBatch: DueRecurringRuleRef[] = Array.from({ length: 5 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(200 + i).padStart(12, "0")}`,
    userId: "user-2",
    nextRunDate: "2026-12-25",
  }));

  const seenCursors: Array<DueRecurringRuleCursor | undefined> = [];
  const notificationsSent: Array<{ recurringTransactionId: string; count: number; totalAmount: number }> = [];

  const repository: IRecurringProcessingRepository = {
    async findDueRuleBatch(params) {
      seenCursors.push(params.cursor);
      assert.equal(params.batchSize, RECURRING_BATCH_SIZE);
      if (!params.cursor) return firstBatch;
      return secondBatch;
    },
    async processSingleRule(params): Promise<ProcessSingleRuleResult> {
      if (params.recurringId.endsWith("000000000001")) {
        throw new Error("Erro transitório simulado");
      }
      if (params.recurringId.endsWith("000000000002")) {
        return {
          status: "SKIPPED_LOCKED",
          recurringId: params.recurringId,
          userId: "user-1",
          recurringName: "Aluguel",
          type: TransactionType.EXPENSE,
          amount: 1000,
          occurrenceDatesGenerated: [],
          lastOccurrenceDate: null,
          closedAfterRun: false,
          categoryIdUsed: null,
          lastTransactionId: null,
        };
      }
      if (params.recurringId.endsWith("000000000003")) {
        return {
          status: "SKIPPED_INACTIVE_ACCOUNT",
          recurringId: params.recurringId,
          userId: "user-1",
          recurringName: "Academia",
          type: TransactionType.EXPENSE,
          amount: 120,
          occurrenceDatesGenerated: [],
          lastOccurrenceDate: null,
          closedAfterRun: false,
          categoryIdUsed: null,
          lastTransactionId: null,
        };
      }
      return {
        status: "PROCESSED",
        recurringId: params.recurringId,
        userId: "user-2",
        recurringName: "Streaming",
        type: TransactionType.EXPENSE,
        amount: 50,
        occurrenceDatesGenerated: ["2026-12-20", "2026-12-25"],
        lastOccurrenceDate: "2026-12-25",
        closedAfterRun: params.recurringId.endsWith("000000000200"),
        categoryIdUsed: null,
        lastTransactionId: "tx-last",
      };
    },
    async processRuleNow(): Promise<ProcessRuleNowResult> {
      throw new Error("not used");
    },
  };

  const fakeNotifications = {
    async notifyRecurringTransactionGenerated(params: {
      recurringTransactionId: string;
      count: number;
      totalAmount: number;
    }) {
      notificationsSent.push({
        recurringTransactionId: params.recurringTransactionId,
        count: params.count,
        totalAmount: params.totalAmount,
      });
      if (params.recurringTransactionId.endsWith("000000000204")) {
        throw new Error("Erro de notificação não deve abortar o batch");
      }
    },
  } as unknown as NotificationsService;

  const warnings: string[] = [];
  const errors: string[] = [];
  const logger: AppLogger = {
    ...noopLogger,
    warn(input) {
      warnings.push(input.event);
    },
    error(input) {
      errors.push(input.event);
    },
  };

  const service = new ProcessDueRecurringTransactionsService(
    repository,
    new InProcessBoundedDispatcher(5),
    logger,
    fakeNotifications,
  );

  const summary = await service.execute(new Date("2026-12-25T06:00:00.000Z"));
  assert.equal(summary.referenceDate, "2026-12-25");
  assert.equal(summary.batchesProcessed, 2);
  assert.equal(summary.rulesScanned, 105);
  assert.equal(summary.rulesFailed, 1);
  assert.equal(summary.rulesSkippedLocked, 1);
  assert.equal(summary.rulesSkippedInactiveEntity, 1);
  assert.equal(summary.rulesProcessed, 102);
  assert.equal(summary.transactionsCreated, 204);
  assert.equal(summary.rulesClosed, 1);
  assert.equal(seenCursors.length, 2);
  assert.equal(seenCursors[0], undefined);
  assert.deepEqual(seenCursors[1], {
    id: firstBatch[99]!.id,
    nextRunDate: firstBatch[99]!.nextRunDate,
  });
  assert.equal(notificationsSent.length, 102);
  assert.equal(errors.length, 1);
  assert.equal(warnings.length, 1);
});

test("PrismaRecurringProcessingRepository.processSingleRule gera pendentes, trata categoria inativa, anti-duplicação e CLOSED", async () => {
  const createdTransactions: Array<Record<string, unknown>> = [];
  const updatedRules: Array<Record<string, unknown>> = [];
  const existingKeys = new Set<string>(["rule-1:2026-12-01"]);

  let currentRuleRecord = {
    id: "rule-1",
    userId: "user-1",
    accountId: "acc-1",
    categoryId: "cat-inactive",
    name: "Internet Fibra",
    description: "Plano 500MB",
    amount: "149.90",
    type: "EXPENSE",
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate: new Date("2026-12-01T00:00:00.000Z"),
    endDate: new Date("2027-01-01T00:00:00.000Z"),
    nextRunDate: new Date("2026-12-01T00:00:00.000Z"),
    status: RecurringTransactionStatus.ACTIVE,
    inactivatedAt: null,
    deletedAt: null,
    createdAt: new Date("2026-11-20T00:00:00.000Z"),
    updatedAt: new Date("2026-11-20T00:00:00.000Z"),
    user: { status: "ACTIVE" },
    account: { id: "acc-1", status: "ACTIVE" },
    category: { id: "cat-inactive", status: "INACTIVE" },
  };

  let lockRows = [{ id: "rule-1" }];

  const prismaClient: PrismaRecurringProcessingClient = {
    $queryRaw: (async () => []) as unknown as PrismaRecurringProcessingClient["$queryRaw"],
    async $transaction<T>(fn: (tx: Parameters<PrismaRecurringProcessingClient["$transaction"]>[0] extends (a: infer A) => unknown ? A : never) => Promise<T>): Promise<T> {
      return fn({
        $queryRaw: (async () => lockRows) as unknown as PrismaRecurringProcessingClient["$queryRaw"],
        recurringTransaction: {
          findUnique: (async () => currentRuleRecord) as never,
          findFirst: (async () => currentRuleRecord) as never,
          update: (async (args: { data: Record<string, unknown> }) => {
            updatedRules.push(args.data);
            return { ...currentRuleRecord, ...args.data };
          }) as never,
        },
        transaction: {
          findFirst: (async (args: { where: { recurringTransactionId: string; recurrenceOccurrenceDate: Date } }) => {
            const key = `${args.where.recurringTransactionId}:${args.where.recurrenceOccurrenceDate.toISOString().slice(0, 10)}`;
            return existingKeys.has(key) ? { id: "existing-tx" } : null;
          }) as never,
          create: (async (args: { data: Record<string, unknown> }) => {
            createdTransactions.push(args.data);
            return args.data;
          }) as never,
        },
        account: {
          update: (async () => ({})) as never,
        },
      });
    },
  };

  const repo = new PrismaRecurringProcessingRepository(prismaClient);

  // 2026-12-01 já existe (duplicada), 2027-01-01 será gerada como PENDING sem categoryId e encerrará a regra (CLOSED).
  const result = await repo.processSingleRule({
    recurringId: "rule-1",
    asOfDate: "2027-01-05",
    maxOccurrences: 31,
    now: new Date("2027-01-05T06:00:00.000Z"),
  });

  assert.equal(result.status, "PROCESSED");
  assert.deepEqual(result.occurrenceDatesGenerated, ["2027-01-01"]);
  assert.equal(result.closedAfterRun, true);
  assert.equal(createdTransactions.length, 1);
  assert.equal(createdTransactions[0]?.categoryId, null);
  assert.equal(createdTransactions[0]?.status, "PENDING");
  assert.equal(createdTransactions[0]?.confirmedAt, null);
  assert.equal(updatedRules[0]?.status, "CLOSED");
  assert.equal((updatedRules[0]?.nextRunDate as Date).toISOString().slice(0, 10), "2027-01-01");

  // Lock indisponível -> SKIPPED_LOCKED
  lockRows = [];
  const skippedLock = await repo.processSingleRule({
    recurringId: "rule-1",
    asOfDate: "2027-01-05",
    maxOccurrences: 31,
    now: new Date(),
  });
  assert.equal(skippedLock.status, "SKIPPED_LOCKED");

  // Usuário inativo -> pula sem avançar nextRunDate
  lockRows = [{ id: "rule-1" }];
  currentRuleRecord = { ...currentRuleRecord, user: { status: "INACTIVE" } };
  const skippedUser = await repo.processSingleRule({
    recurringId: "rule-1",
    asOfDate: "2027-01-05",
    maxOccurrences: 31,
    now: new Date(),
  });
  assert.equal(skippedUser.status, "SKIPPED_INACTIVE_USER");
  assert.equal(updatedRules.length, 1);
});

test("PrismaRecurringProcessingRepository.processRuleNow cria transação CONFIRMED, atualiza saldo e respeita bloqueios", async () => {
  const accountUpdates: Array<Record<string, unknown>> = [];
  const createdTransactions: Array<Record<string, unknown>> = [];

  let ruleRecord: {
    id: string;
    userId: string;
    accountId: string;
    categoryId: string | null;
    name: string;
    description: string | null;
    amount: string;
    type: string;
    frequency: RecurringFrequency;
    interval: number;
    startDate: Date;
    endDate: Date;
    nextRunDate: Date;
    status: RecurringTransactionStatus;
    inactivatedAt: Date | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    account: { id: string; status: string };
    category: { id: string; status: string };
  } = {
    id: "11111111-1111-4111-8111-111111111111",
    userId: "user-1",
    accountId: "acc-1",
    categoryId: "cat-1",
    name: "Aluguel",
    description: "Apartamento",
    amount: "2200.00",
    type: "EXPENSE",
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate: new Date("2026-12-10T00:00:00.000Z"),
    endDate: new Date("2026-12-10T00:00:00.000Z"),
    nextRunDate: new Date("2026-12-10T00:00:00.000Z"),
    status: RecurringTransactionStatus.ACTIVE,
    inactivatedAt: null,
    deletedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    account: { id: "acc-1", status: "ACTIVE" },
    category: { id: "cat-1", status: "ACTIVE" },
  };
  let existingTx: { id: string } | null = null;

  const prismaClient: PrismaRecurringProcessingClient = {
    $queryRaw: (async () => []) as unknown as PrismaRecurringProcessingClient["$queryRaw"],
    async $transaction<T>(fn: (tx: Parameters<PrismaRecurringProcessingClient["$transaction"]>[0] extends (a: infer A) => unknown ? A : never) => Promise<T>): Promise<T> {
      return fn({
        $queryRaw: (async () => [{ id: ruleRecord.id }]) as unknown as PrismaRecurringProcessingClient["$queryRaw"],
        recurringTransaction: {
          findUnique: (async () => ruleRecord) as never,
          findFirst: (async () => ruleRecord) as never,
          update: (async (args: { data: Record<string, unknown> }) => ({
            ...ruleRecord,
            ...args.data,
          })) as never,
        },
        transaction: {
          findFirst: (async () => existingTx) as never,
          create: (async (args: { data: Record<string, unknown> }) => {
            createdTransactions.push(args.data);
            return args.data;
          }) as never,
        },
        account: {
          update: (async (args: { data: Record<string, unknown> }) => {
            accountUpdates.push(args.data);
            return {};
          }) as never,
        },
      });
    },
  };

  const repo = new PrismaRecurringProcessingRepository(prismaClient);
  const now = new Date("2026-12-25T14:00:00.000Z");
  const outcome = await repo.processRuleNow({
    recurringId: ruleRecord.id,
    userId: "user-1",
    todayDate: "2026-12-25",
    now,
  });

  assert.equal(outcome.transaction.status, "CONFIRMED");
  assert.equal(outcome.transaction.transactionDate, "2026-12-25");
  assert.equal(outcome.transaction.recurrenceOccurrenceDate, "2026-12-10");
  assert.equal(outcome.transaction.recurringTransactionId, ruleRecord.id);
  assert.equal(outcome.recurringTransaction.status, RecurringTransactionStatus.CLOSED);
  assert.deepEqual(accountUpdates[0]?.currentBalance, { decrement: "2200.00" });

  // Ocorrência duplicada -> 409
  existingTx = { id: "dup-tx" };
  await assert.rejects(
    repo.processRuleNow({ recurringId: ruleRecord.id, userId: "user-1", todayDate: "2026-12-25", now }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );

  // Regra CLOSED -> 409
  existingTx = null;
  ruleRecord = { ...ruleRecord, status: RecurringTransactionStatus.CLOSED };
  await assert.rejects(
    repo.processRuleNow({ recurringId: ruleRecord.id, userId: "user-1", todayDate: "2026-12-25", now }),
    (err: unknown) => err instanceof AppError && err.status === 409,
  );
});
