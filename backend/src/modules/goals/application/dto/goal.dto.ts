import type {
  ContributionKind,
  GoalContributionMode,
  GoalStatus,
} from "../../domain/enums/goal.enums.js";

export interface GoalSummaryDto {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  targetAmount: number | null;
  currentAmount: number;
  progressPercentage: number | null;
  remainingAmount: number | null;
  monthlyRequiredAmount: number | null;
  targetDate: string | null;
  status: GoalStatus;
  completedAt: string | null;
  convertedGroupId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type GoalDetailDto = GoalSummaryDto;

export interface GoalContributionDto {
  id: string;
  goalId: string;
  userId: string;
  mode: GoalContributionMode;
  accountId: string | null;
  accountName: string | null;
  destinationAccountId: string | null;
  destinationAccountName: string | null;
  kind: ContributionKind;
  transactionId: string | null;
  isReversed: boolean;
  amount: number;
  description: string | null;
  contributedAt: string;
  createdAt: string;
}

export interface GoalContributionSeriesPointDto {
  date: string;
  totalAmount: number;
  cumulativeAmount: number;
}

export interface GoalContributionsResponseDto {
  items: GoalContributionDto[];
  series: GoalContributionSeriesPointDto[];
}

export interface CreateGoalContributionResultDto {
  contribution: GoalContributionDto;
  goal: GoalSummaryDto;
}

export interface ReverseGoalContributionResultDto {
  reversal: GoalContributionDto;
  goal: GoalSummaryDto;
}
