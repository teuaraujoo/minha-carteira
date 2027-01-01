"use client";

import { apiRequest } from "@/services/api-client";

export type GoalStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "CONVERTED";
export type ContributionKind = "CONTRIBUTION" | "REVERSAL";
export type GoalContributionMode = "EXPENSE" | "TRANSFER" | "RECORD_ONLY";

export interface PaginationMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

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

export interface CreateGoalPayload {
  name: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  targetAmount?: number | null;
  targetDate?: string | null;
}

export interface UpdateGoalPayload {
  name?: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
  targetAmount?: number | null;
  targetDate?: string | null;
  status?: GoalStatus;
}

export interface CreateGoalContributionPayload {
  mode: GoalContributionMode;
  accountId?: string | null;
  destinationAccountId?: string | null;
  amount: number;
  description?: string | null;
  contributedAt?: string;
}

export interface CreateGoalContributionResultDto {
  contribution: GoalContributionDto;
  goal: GoalSummaryDto;
}

export interface ReverseGoalContributionResultDto {
  reversal: GoalContributionDto;
  goal: GoalSummaryDto;
}

export const goalsService = {
  async listGoals(
    status?: GoalStatus,
    page = 1,
    pageSize = 20,
  ): Promise<{ items: GoalSummaryDto[]; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<GoalSummaryDto[], PaginationMetaDto>("/api/v1/goals", {
      query: { status, page, pageSize },
    });
    return { items: data, meta };
  },

  async getGoalById(goalId: string): Promise<GoalDetailDto> {
    const { data } = await apiRequest<GoalDetailDto>(
      `/api/v1/goals/${encodeURIComponent(goalId)}`,
    );
    return data;
  },

  async createGoal(payload: CreateGoalPayload): Promise<GoalSummaryDto> {
    const { data } = await apiRequest<GoalSummaryDto>("/api/v1/goals", {
      method: "POST",
      body: payload,
    });
    return data;
  },

  async updateGoal(goalId: string, payload: UpdateGoalPayload): Promise<GoalSummaryDto> {
    const { data } = await apiRequest<GoalSummaryDto>(
      `/api/v1/goals/${encodeURIComponent(goalId)}`,
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },

  async deleteGoal(goalId: string): Promise<void> {
    await apiRequest<void>(`/api/v1/goals/${encodeURIComponent(goalId)}`, {
      method: "DELETE",
    });
  },

  async contribute(
    goalId: string,
    payload: CreateGoalContributionPayload,
  ): Promise<CreateGoalContributionResultDto> {
    const { data } = await apiRequest<CreateGoalContributionResultDto>(
      `/api/v1/goals/${encodeURIComponent(goalId)}/contributions`,
      {
        method: "POST",
        body: payload,
      },
    );
    return data;
  },

  async reverseContribution(
    goalId: string,
    contributionId: string,
  ): Promise<ReverseGoalContributionResultDto> {
    const { data } = await apiRequest<ReverseGoalContributionResultDto>(
      `/api/v1/goals/${encodeURIComponent(goalId)}/contributions/${encodeURIComponent(contributionId)}/reverse`,
      {
        method: "POST",
      },
    );
    return data;
  },

  async listContributions(
    goalId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{ data: GoalContributionsResponseDto; meta: PaginationMetaDto }> {
    const { data, meta } = await apiRequest<GoalContributionsResponseDto, PaginationMetaDto>(
      `/api/v1/goals/${encodeURIComponent(goalId)}/contributions`,
      {
        query: { page, pageSize },
      },
    );
    return { data, meta };
  },
};
