import type { GoalContribution } from "../entities/goal-contribution.entity.js";
import type { Goal } from "../entities/goal.entity.js";

export interface GoalContributionWithAccount {
  contribution: GoalContribution;
  account: { id: string; name: string } | null;
}

export interface GoalContributionSeriesItem {
  date: string;
  totalAmount: number;
  cumulativeAmount: number;
}

export interface RecordGoalContributionInput {
  contributionId: string;
  transactionId: string;
  goalId: string;
  userId: string;
  accountId: string;
  amount: number;
  description: string | null;
  transactionDescription: string;
  contributedAt: Date;
}

export interface RecordGoalContributionResult {
  contribution: GoalContributionWithAccount;
  updatedGoal: Goal;
}

export interface IGoalContributionRepository {
  recordContributionWithTransaction(input: RecordGoalContributionInput): Promise<RecordGoalContributionResult>;
  listByGoal(params: {
    goalId: string;
    userId: string;
    offset: number;
    limit: number;
  }): Promise<{ items: GoalContributionWithAccount[]; total: number }>;
  getSeriesByGoal(goalId: string, userId: string): Promise<GoalContributionSeriesItem[]>;
}
