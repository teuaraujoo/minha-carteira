import assert from "node:assert/strict";
import test from "node:test";
import {
  contributionIdParamSchema,
  createGoalContributionSchema,
  createGoalSchema,
  updateGoalSchema,
} from "../../../src/modules/goals/presentation/schemas/goal.schemas.js";
import { GoalContributionMode } from "../../../src/modules/goals/domain/enums/goal.enums.js";

const validAccountId = "11111111-1111-4111-8111-111111111111";

test("goal.schemas aceita datas YYYY-MM-DD e ISO-8601 válidas na faixa 1900..2100", () => {
  const civilCreate = createGoalSchema.safeParse({
    name: "Reserva de emergência",
    targetDate: "2026-12-31",
  });
  assert.equal(civilCreate.success, true);
  if (civilCreate.success) {
    assert.ok(civilCreate.data.targetDate instanceof Date);
    assert.equal(civilCreate.data.targetDate.toISOString(), "2026-12-31T00:00:00.000Z");
  }

  const isoCreate = createGoalSchema.safeParse({
    name: "Viagem",
    targetDate: "2028-02-29T15:30:00.000Z",
  });
  assert.equal(isoCreate.success, true);

  const nullUpdate = updateGoalSchema.safeParse({
    targetDate: null,
  });
  assert.equal(nullUpdate.success, true);

  const offsetContrib = createGoalContributionSchema.safeParse({
    accountId: validAccountId,
    amount: 100,
    contributedAt: "2026-12-16T21:00:00-03:00",
  });
  assert.equal(offsetContrib.success, true);
  if (offsetContrib.success) {
    assert.ok(offsetContrib.data.contributedAt instanceof Date);
  }
});

test("goal.schemas rejeita booleanos, números, formatos inválidos e datas inexistentes no calendário", () => {
  const invalidValues: unknown[] = [
    true,
    false,
    0,
    123456,
    {},
    [],
    "2026-02-31",
    "2025-02-29",
    "2026-13-01",
    "2026-00-10",
    "1899-12-31",
    "2101-01-01",
    "2026-02-31T10:00:00Z",
    "16/12/2026",
    "amanhã",
    "",
  ];

  for (const invalidDate of invalidValues) {
    assert.equal(
      createGoalSchema.safeParse({ name: "Meta teste", targetDate: invalidDate }).success,
      false,
      `createGoalSchema deveria rejeitar targetDate=${JSON.stringify(invalidDate)}`,
    );
    assert.equal(
      updateGoalSchema.safeParse({ targetDate: invalidDate }).success,
      false,
      `updateGoalSchema deveria rejeitar targetDate=${JSON.stringify(invalidDate)}`,
    );
    assert.equal(
      createGoalContributionSchema.safeParse({
        accountId: validAccountId,
        amount: 50,
        contributedAt: invalidDate,
      }).success,
      false,
      `createGoalContributionSchema deveria rejeitar contributedAt=${JSON.stringify(invalidDate)}`,
    );
  }
});

test("createGoalContributionSchema e contributionIdParamSchema validam modos EXPENSE, TRANSFER e RECORD_ONLY", () => {
  const destId = "22222222-2222-4222-8222-222222222222";

  // Default sem mode -> EXPENSE (exige accountId)
  const legacyExpense = createGoalContributionSchema.safeParse({
    accountId: validAccountId,
    amount: 100,
  });
  assert.equal(legacyExpense.success, true);
  if (legacyExpense.success) {
    assert.equal(legacyExpense.data.mode, GoalContributionMode.EXPENSE);
  }
  assert.equal(
    createGoalContributionSchema.safeParse({ mode: GoalContributionMode.EXPENSE, amount: 100 }).success,
    false,
  );
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.EXPENSE,
      accountId: validAccountId,
      destinationAccountId: destId,
      amount: 100,
    }).success,
    false,
  );

  // TRANSFER exige origem e destino distintos
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.TRANSFER,
      accountId: validAccountId,
      destinationAccountId: destId,
      amount: 250,
    }).success,
    true,
  );
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.TRANSFER,
      accountId: validAccountId,
      destinationAccountId: validAccountId,
      amount: 250,
    }).success,
    false,
  );

  // RECORD_ONLY permite accountId opcional ou null, proíbe destinationAccountId
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.RECORD_ONLY,
      amount: 300,
    }).success,
    true,
  );
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.RECORD_ONLY,
      accountId: validAccountId,
      amount: 300,
    }).success,
    true,
  );
  assert.equal(
    createGoalContributionSchema.safeParse({
      mode: GoalContributionMode.RECORD_ONLY,
      accountId: validAccountId,
      destinationAccountId: destId,
      amount: 300,
    }).success,
    false,
  );

  assert.equal(
    contributionIdParamSchema.safeParse({
      goalId: validAccountId,
      contributionId: destId,
    }).success,
    true,
  );
});
