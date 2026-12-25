import assert from "node:assert/strict";
import test from "node:test";
import {
  OnboardingGoal,
  OnboardingStepKey,
} from "../../src/modules/users/domain/enums/users.enums.js";
import type { OnboardingProgressCounts } from "../../src/modules/users/domain/interfaces/user-onboarding-repository.interface.js";
import { buildPersonalizedOnboardingChecklist } from "../../src/modules/users/domain/services/onboarding-checklist.builder.js";

const emptyCounts: OnboardingProgressCounts = {
  accountsCount: 0,
  transactionsCount: 0,
  recurringCount: 0,
  budgetsCount: 0,
  goalsCount: 0,
  groupsOrFriendsCount: 0,
};

test("buildPersonalizedOnboardingChecklist prioriza passo 4 por objetivo e mantém 5 passos únicos", () => {
  const cases: Array<[OnboardingGoal[], OnboardingStepKey, OnboardingStepKey]> = [
    [[], OnboardingStepKey.FIRST_BUDGET, OnboardingStepKey.FIRST_RECURRING],
    [
      [OnboardingGoal.CONTROL_SPENDING],
      OnboardingStepKey.FIRST_BUDGET,
      OnboardingStepKey.FIRST_RECURRING,
    ],
    [
      [OnboardingGoal.TRACK_FIXED_BILLS],
      OnboardingStepKey.FIRST_RECURRING,
      OnboardingStepKey.FIRST_GOAL,
    ],
    [
      [OnboardingGoal.SAVE_FOR_GOAL],
      OnboardingStepKey.FIRST_GOAL,
      OnboardingStepKey.FIRST_RECURRING,
    ],
    [
      [OnboardingGoal.SHARED_GROUPS],
      OnboardingStepKey.FIRST_SOCIAL_GROUP,
      OnboardingStepKey.FIRST_RECURRING,
    ],
    [
      [OnboardingGoal.SAVE_FOR_GOAL, OnboardingGoal.SHARED_GROUPS],
      OnboardingStepKey.FIRST_GOAL,
      OnboardingStepKey.FIRST_SOCIAL_GROUP,
    ],
  ];

  for (const [goals, expectedStep4, expectedStep5] of cases) {
    const checklist = buildPersonalizedOnboardingChecklist(goals, emptyCounts);
    assert.equal(checklist.steps.length, 5);
    assert.equal(checklist.totalCount, 5);
    assert.equal(checklist.completedCount, 1);
    assert.equal(checklist.progressPercent, 20);
    assert.equal(checklist.steps[0]?.key, OnboardingStepKey.ACCOUNT_REGISTERED);
    assert.equal(checklist.steps[0]?.completed, true);
    assert.equal(checklist.steps[1]?.key, OnboardingStepKey.FIRST_FINANCIAL_ACCOUNT);
    assert.equal(checklist.steps[2]?.key, OnboardingStepKey.FIRST_TRANSACTION);
    assert.equal(checklist.steps[3]?.key, expectedStep4);
    assert.equal(checklist.steps[3]?.highlighted, true);
    assert.equal(checklist.steps[4]?.key, expectedStep5);
    assert.equal(checklist.steps[4]?.highlighted, false);

    const uniqueKeys = new Set(checklist.steps.map((step) => step.key));
    assert.equal(uniqueKeys.size, 5);
  }
});

test("buildPersonalizedOnboardingChecklist calcula progresso exato conforme contagens reais", () => {
  const checklist = buildPersonalizedOnboardingChecklist(
    [OnboardingGoal.TRACK_FIXED_BILLS, OnboardingGoal.CONTROL_SPENDING],
    {
      accountsCount: 1,
      transactionsCount: 1,
      recurringCount: 1,
      budgetsCount: 1,
      goalsCount: 0,
      groupsOrFriendsCount: 0,
    },
  );

  assert.equal(checklist.completedCount, 5);
  assert.equal(checklist.totalCount, 5);
  assert.equal(checklist.progressPercent, 100);
  assert.equal(checklist.steps.every((step) => step.completed), true);
});
