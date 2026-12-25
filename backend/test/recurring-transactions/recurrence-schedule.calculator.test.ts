import assert from "node:assert/strict";
import test from "node:test";
import { RecurringFrequency } from "../../src/modules/recurring-transactions/domain/enums/recurring-transaction.enums.js";
import {
  civilDateKeyToUtcDate,
  computeNextOccurrenceDate,
  formatUtcCivilDateKey,
  getDaysInMonth,
  getSaoPauloCivilDateKey,
} from "../../src/modules/recurring-transactions/domain/services/recurrence-schedule.calculator.js";

test("getSaoPauloCivilDateKey respeita a virada do dia no fuso America/Sao_Paulo (-03:00)", () => {
  // 2026-12-26 02:59:59 UTC == 2026-12-25 23:59:59 America/Sao_Paulo
  assert.equal(getSaoPauloCivilDateKey(new Date("2026-12-26T02:59:59.000Z")), "2026-12-25");
  // 2026-12-26 03:00:00 UTC == 2026-12-26 00:00:00 America/Sao_Paulo
  assert.equal(getSaoPauloCivilDateKey(new Date("2026-12-26T03:00:00.000Z")), "2026-12-26");
});

test("computeNextOccurrenceDate calcula DAILY e WEEKLY com intervalos", () => {
  assert.equal(
    computeNextOccurrenceDate({
      frequency: RecurringFrequency.DAILY,
      interval: 1,
      startDate: "2026-01-31",
      currentOccurrenceDate: "2026-01-31",
    }),
    "2026-02-01",
  );

  assert.equal(
    computeNextOccurrenceDate({
      frequency: RecurringFrequency.DAILY,
      interval: 3,
      startDate: "2026-02-27",
      currentOccurrenceDate: "2026-02-27",
    }),
    "2026-03-02",
  );

  assert.equal(
    computeNextOccurrenceDate({
      frequency: RecurringFrequency.WEEKLY,
      interval: 2,
      startDate: "2026-12-01",
      currentOccurrenceDate: "2026-12-15",
    }),
    "2026-12-29",
  );
});

test("computeNextOccurrenceDate preserva âncora civil de dia 29/30/31 em MONTHLY", () => {
  const startDate = "2026-01-31";
  const feb = computeNextOccurrenceDate({
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate,
    currentOccurrenceDate: "2026-01-31",
  });
  assert.equal(feb, "2026-02-28");

  const mar = computeNextOccurrenceDate({
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate,
    currentOccurrenceDate: feb,
  });
  assert.equal(mar, "2026-03-31");

  const apr = computeNextOccurrenceDate({
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate,
    currentOccurrenceDate: mar,
  });
  assert.equal(apr, "2026-04-30");

  const may = computeNextOccurrenceDate({
    frequency: RecurringFrequency.MONTHLY,
    interval: 1,
    startDate,
    currentOccurrenceDate: apr,
  });
  assert.equal(may, "2026-05-31");

  // Ano bissexto com âncora 29
  assert.equal(
    computeNextOccurrenceDate({
      frequency: RecurringFrequency.MONTHLY,
      interval: 1,
      startDate: "2024-01-29",
      currentOccurrenceDate: "2024-01-29",
    }),
    "2024-02-29",
  );
});

test("computeNextOccurrenceDate preserva âncora civil de 29/02 em YEARLY", () => {
  const y2025 = computeNextOccurrenceDate({
    frequency: RecurringFrequency.YEARLY,
    interval: 1,
    startDate: "2024-02-29",
    currentOccurrenceDate: "2024-02-29",
  });
  assert.equal(y2025, "2025-02-28");

  const y2028 = computeNextOccurrenceDate({
    frequency: RecurringFrequency.YEARLY,
    interval: 4,
    startDate: "2024-02-29",
    currentOccurrenceDate: "2024-02-29",
  });
  assert.equal(y2028, "2028-02-29");
});

test("helpers de conversão civil e dias no mês funcionam corretamente", () => {
  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 2), 28);
  const utc = civilDateKeyToUtcDate("2026-12-25");
  assert.equal(formatUtcCivilDateKey(utc), "2026-12-25");
});
