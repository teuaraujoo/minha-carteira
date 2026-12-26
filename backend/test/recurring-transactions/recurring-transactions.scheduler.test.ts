import assert from "node:assert/strict";
import test from "node:test";
import {
  getSaoPauloDailyClockParts,
  RecurringTransactionsScheduler,
} from "../../src/modules/recurring-transactions/infrastructure/schedulers/recurring-transactions.scheduler.js";
import { noopLogger, type AppLogger } from "../../src/shared/application/logging/app-logger.js";

test("getSaoPauloDailyClockParts extrai data civil e hora correta em America/Sao_Paulo", () => {
  // 03:15 BRT == 06:15 UTC
  const parts = getSaoPauloDailyClockParts(new Date("2026-12-25T06:15:00.000Z"));
  assert.equal(parts.dateKey, "2026-12-25");
  assert.equal(parts.hour, 3);
});

test("RecurringTransactionsScheduler executa apenas às 03h BRT, uma vez por dia, com guarda de concorrência", async () => {
  let executions = 0;
  const errors: string[] = [];
  const logger: AppLogger = {
    ...noopLogger,
    error(input) {
      errors.push(input.event);
    },
  };

  const scheduler = new RecurringTransactionsScheduler(
    {
      execute: async () => {
        executions += 1;
        return {
          referenceDate: "2026-12-25",
          batchesProcessed: 0,
          rulesScanned: 0,
          rulesProcessed: 0,
          transactionsCreated: 0,
          rulesClosed: 0,
          rulesSkippedLocked: 0,
          rulesSkippedInactiveEntity: 0,
          rulesFailed: 0,
        };
      },
    },
    logger,
  );

  // Fora das 03h BRT (02:30 BRT = 05:30 UTC)
  assert.equal(await scheduler.runIfDue(new Date("2026-12-25T05:30:00.000Z")), false);
  assert.equal(executions, 0);

  // Às 03:05 BRT -> executa
  assert.equal(await scheduler.runIfDue(new Date("2026-12-25T06:05:00.000Z")), true);
  assert.equal(executions, 1);

  // Segunda chamada no mesmo dia às 03:20 BRT -> ignorada
  assert.equal(await scheduler.runIfDue(new Date("2026-12-25T06:20:00.000Z")), false);
  assert.equal(executions, 1);

  // Dia seguinte às 03:01 BRT -> executa novamente
  assert.equal(await scheduler.runIfDue(new Date("2026-12-26T06:01:00.000Z")), true);
  assert.equal(executions, 2);

  // Falha inesperada -> registra error log e retorna false
  const failingScheduler = new RecurringTransactionsScheduler(
    {
      execute: async () => {
        throw new Error("DB indisponível");
      },
    },
    logger,
  );
  assert.equal(await failingScheduler.runIfDue(new Date("2026-12-25T06:05:00.000Z")), false);
  assert.deepEqual(errors, ["recurring_transactions.scheduler.failed"]);
});
