import type { GoalContribution } from "../entities/goal-contribution.entity.js";
import type { Goal } from "../entities/goal.entity.js";
import type { GoalContributionMode } from "../enums/goal.enums.js";

export interface GoalContributionWithAccount {
  contribution: GoalContribution;
  account: { id: string; name: string } | null;
  destinationAccount?: { id: string; name: string } | null | undefined;
  isReversed?: boolean | undefined;
}

export interface GoalContributionSeriesItem {
  date: string;
  totalAmount: number;
  cumulativeAmount: number;
}

export interface RecordGoalContributionInput {
  contributionId: string;
  transactionId: string | null;
  goalId: string;
  userId: string;
  mode?: GoalContributionMode | undefined;
  accountId: string | null;
  destinationAccountId?: string | null | undefined;
  categoryId?: string | null | undefined;
  amount: number;
  description: string | null;
  transactionDescription: string;
  contributedAt: Date;
}

export interface RecordGoalContributionResult {
  contribution: GoalContributionWithAccount;
  updatedGoal: Goal;
}

export interface ReverseGoalContributionInput {
  reversalId: string;
  goalId: string;
  contributionId: string;
  userId: string;
  reversedAt: Date;
}

export interface ReverseGoalContributionResult {
  reversal: GoalContributionWithAccount;
  updatedGoal: Goal;
}

export interface IGoalContributionRepository {
  recordContributionWithTransaction(input: RecordGoalContributionInput): Promise<RecordGoalContributionResult>;
  reverseContribution?(input: ReverseGoalContributionInput): Promise<ReverseGoalContributionResult>;
  listByGoal(params: {
    goalId: string;
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GoalContributionWithAccount[]; total: number }>;
  getSeriesByGoal(goalId: string, userId: string): Promise<GoalContributionSeriesItem[]>;
}
