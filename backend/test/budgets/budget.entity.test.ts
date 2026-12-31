import assert from "node:assert/strict";
import test from "node:test";
import {
  BUDGET_WARNING_THRESHOLD_PERCENT,
  Budget,
  MAX_BUDGET_LIMIT_AMOUNT,
  calculateBudgetMetrics,
  formatBudgetCompetence,
  getCurrentSaoPauloCompetence,
  getPreviousCompetence,
} from "../../src/modules/budgets/domain/entities/budget.entity.js";
import { BudgetAlertStatus } from "../../src/modules/budgets/domain/enums/budget.enums.js";
import {
  createBudgetSchema,
  updateBudgetSchema,
} from "../../src/modules/budgets/presentation/schemas/budgets.schemas.js";

const now = new Date("2026-12-06T10:00:00.000Z");
const userId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";

test("Budget.create normaliza observações opcionais e valida competência e limite", () => {
  const budget = Budget.create({
    userId,
    categoryId,
    year: 2026,
    month: 12,
    limitAmount: 1200.5,
    notes: "  Inclui supermercado e feira  ",
    now,
  });

  assert.equal(budget.year, 2026);
  assert.equal(budget.month, 12);
  assert.equal(budget.limitAmount, 1200.5);
  assert.equal(budget.notes, "Inclui supermercado e feira");

  const emptyNotesBudget = Budget.create({
    userId,
    categoryId,
    year: 2026,
    month: 12,
    limitAmount: 500,
    notes: "   ",
    now,
  });
  assert.equal(emptyNotesBudget.notes, null);
});

test("Budget rejeita ano, mês, limite e observações inválidos", () => {
  for (const invalidYear of [1999, 2101, 2026.5, Number.NaN]) {
    assert.throws(() =>
      Budget.create({
        userId,
        categoryId,
        year: invalidYear,
        month: 12,
        limitAmount: 500,
        now,
      }),
    );
  }

  for (const invalidMonth of [0, 13, -1, 6.5, Number.NaN]) {
    assert.throws(() =>
      Budget.create({
        userId,
        categoryId,
        year: 2026,
        month: invalidMonth,
        limitAmount: 500,
        now,
      }),
    );
  }

  for (const invalidAmount of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, 10.123, 1_000_000_000_000]) {
    assert.throws(() =>
      Budget.create({
        userId,
        categoryId,
        year: 2026,
        month: 12,
        limitAmount: invalidAmount,
        now,
      }),
    );
  }

  assert.throws(() =>
    Budget.create({
      userId,
      categoryId,
      year: 2026,
      month: 12,
      limitAmount: 500,
      notes: "a".repeat(301),
      now,
    }),
  );
});

test("Budget.updateDetails atualiza apenas limitAmount e notes e valida updatedAt", () => {
  const budget = Budget.create({
    userId,
    categoryId,
    year: 2026,
    month: 12,
    limitAmount: 1000,
    notes: "Inicial",
    now,
  });

  const later = new Date("2026-12-06T12:00:00.000Z");
  budget.updateDetails({ limitAmount: 1500, notes: "  Ajustado  " }, later);
  assert.equal(budget.limitAmount, 1500);
  assert.equal(budget.notes, "Ajustado");
  assert.equal(budget.updatedAt.toISOString(), later.toISOString());

  budget.updateDetails({ notes: null }, new Date("2026-12-06T13:00:00.000Z"));
  assert.equal(budget.notes, null);
  assert.equal(budget.limitAmount, 1500);

  assert.throws(() =>
    budget.updateDetails({ limitAmount: 900 }, new Date("2026-12-06T09:00:00.000Z")),
  );
});

test("calculateBudgetMetrics aplica limiar fixo de 80%, mantém pendentes separados e suporta estouro negativo", () => {
  assert.equal(BUDGET_WARNING_THRESHOLD_PERCENT, 80);

  const onTrack = calculateBudgetMetrics(1000, 799.9, 500);
  assert.equal(onTrack.spentAmount, 799.9);
  assert.equal(onTrack.pendingAmount, 500);
  assert.equal(onTrack.remainingAmount, 200.1);
  assert.equal(onTrack.usagePercentage, 80); // 79.99% arredonda para 80.0%
  assert.equal(onTrack.alertStatus, BudgetAlertStatus.WARNING);

  const safeBelow = calculateBudgetMetrics(1000, 790, 400);
  assert.equal(safeBelow.usagePercentage, 79);
  assert.equal(safeBelow.alertStatus, BudgetAlertStatus.ON_TRACK);
  assert.equal(safeBelow.pendingAmount, 400);

  const exactWarning = calculateBudgetMetrics(1000, 800, 0);
  assert.equal(exactWarning.usagePercentage, 80);
  assert.equal(exactWarning.remainingAmount, 200);
  assert.equal(exactWarning.alertStatus, BudgetAlertStatus.WARNING);

  const exactExceeded = calculateBudgetMetrics(1000, 1000, 50);
  assert.equal(exactExceeded.usagePercentage, 100);
  assert.equal(exactExceeded.remainingAmount, 0);
  assert.equal(exactExceeded.alertStatus, BudgetAlertStatus.EXCEEDED);

  const overBudget = calculateBudgetMetrics(1000, 1250.75, 100);
  assert.equal(overBudget.remainingAmount, -250.75);
  assert.equal(overBudget.usagePercentage, 125.1);
  assert.equal(overBudget.alertStatus, BudgetAlertStatus.EXCEEDED);
});

test("getPreviousCompetence calcula virada de ano corretamente", () => {
  assert.deepEqual(getPreviousCompetence(2027, 1), { year: 2026, month: 12 });
  assert.deepEqual(getPreviousCompetence(2026, 6), { year: 2026, month: 5 });
  assert.throws(() => getPreviousCompetence(2000, 1));
});

test("Budget e schemas Zod suportam valores altos com 2 casas decimais e rejeitam campos extras no PATCH", () => {
  for (const validAmount of [0.01, 10000000.03, 555555555555.55, MAX_BUDGET_LIMIT_AMOUNT]) {
    const parsedCreate = createBudgetSchema.safeParse({
      categoryId,
      year: 2026,
      month: 12,
      limitAmount: validAmount,
    });
    assert.equal(parsedCreate.success, true);

    const parsedUpdate = updateBudgetSchema.safeParse({ limitAmount: validAmount });
    assert.equal(parsedUpdate.success, true);
  }

  for (const invalidAmount of [10.123, 0.001, 1.005]) {
    assert.equal(updateBudgetSchema.safeParse({ limitAmount: invalidAmount }).success, false);
  }

  // PATCH não pode aceitar categoryId, year nem month (.strict()).
  assert.equal(
    updateBudgetSchema.safeParse({ limitAmount: 1000, categoryId }).success,
    false,
  );
  assert.equal(
    updateBudgetSchema.safeParse({ limitAmount: 1000, year: 2027 }).success,
    false,
  );
  assert.equal(
    updateBudgetSchema.safeParse({ limitAmount: 1000, month: 1 }).success,
    false,
  );
  assert.equal(updateBudgetSchema.safeParse({}).success, false);
  assert.equal(updateBudgetSchema.safeParse({ autoRenew: true }).success, true);
  assert.equal(updateBudgetSchema.safeParse({ autoRenew: "true" }).success, false);
  assert.equal(
    createBudgetSchema.safeParse({
      categoryId,
      year: 2026,
      month: 12,
      limitAmount: 500,
      autoRenew: true,
    }).success,
    true,
  );
});

test("Budget suporta autoRenew, formatBudgetCompetence e fuso America/Sao_Paulo na virada do mês", () => {
  const created = Budget.create({
    userId,
    categoryId,
    year: 2026,
    month: 1,
    limitAmount: 800,
    now,
  });
  assert.equal(created.autoRenew, false);
  assert.equal(created.autoRenewedToCompetence, null);

  created.updateDetails({ autoRenew: true }, new Date("2026-12-06T12:00:00.000Z"));
  assert.equal(created.autoRenew, true);
  assert.equal(created.toJSON().autoRenew, true);

  assert.equal(formatBudgetCompetence(2026, 1), "2026-01");
  assert.equal(formatBudgetCompetence(2026, 12), "2026-12");

  // 2026-02-01 02:30 UTC ainda é 2026-01-31 23:30 em America/Sao_Paulo (-03:00).
  assert.deepEqual(
    getCurrentSaoPauloCompetence(new Date("2026-02-01T02:30:00.000Z")),
    { year: 2026, month: 1, competence: "2026-01" },
  );
  // 2026-02-01 03:00 UTC já é 2026-02-01 00:00 em America/Sao_Paulo.
  assert.deepEqual(
    getCurrentSaoPauloCompetence(new Date("2026-02-01T03:00:00.000Z")),
    { year: 2026, month: 2, competence: "2026-02" },
  );
});
