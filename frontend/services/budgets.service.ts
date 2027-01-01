"use client";

import type { CategoryStatus } from "@/components/categories/category-catalog";
import { apiRequest } from "@/services/api-client";

export type BudgetAlertStatus = "ON_TRACK" | "WARNING" | "EXCEEDED";
export type BudgetAlertStatusFilter = BudgetAlertStatus | "ALL";
export type BudgetSortBy =
  | "usagePercentage"
  | "limitAmount"
  | "spentAmount"
  | "categoryName"
  | "createdAt";
export type BudgetSortOrder = "asc" | "desc";

export interface BudgetCategoryDto {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  status: CategoryStatus;
  isDefault: boolean;
}

export interface BudgetDto {
  id: string;
  categoryId: string;
  category: BudgetCategoryDto;
  year: number;
  month: number;
  limitAmount: number;
  notes: string | null;
  autoRenew: boolean;
  spentAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usagePercentage: number;
  alertStatus: BudgetAlertStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ListBudgetsMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  year: number;
  month: number;
  totalLimit: number;
  totalSpent: number;
  totalPending: number;
  totalRemaining: number;
  overallPercentage: number;
  onTrackCount: number;
  warningCount: number;
  exceededCount: number;
}

export interface ListBudgetsParams {
  year?: number;
  month?: number;
  page?: number;
  pageSize?: number;
  alertStatus?: BudgetAlertStatusFilter;
  search?: string;
  sortBy?: BudgetSortBy;
  sortOrder?: BudgetSortOrder;
}

export interface CreateBudgetPayload {
  categoryId: string;
  year: number;
  month: number;
  limitAmount: number;
  notes?: string | null;
  autoRenew?: boolean;
}

export interface UpdateBudgetPayload {
  limitAmount?: number;
  notes?: string | null;
  autoRenew?: boolean;
}

export interface CopyPreviousBudgetsPayload {
  year: number;
  month: number;
}

export interface CopyPreviousBudgetsResponseDto {
  sourceYear: number;
  sourceMonth: number;
  targetYear: number;
  targetMonth: number;
  copiedCount: number;
  skippedCount: number;
  items: BudgetDto[];
}

export const budgetsService = {
  async list(params: ListBudgetsParams = {}) {
    const { data, meta } = await apiRequest<BudgetDto[], ListBudgetsMetaDto>(
      "/api/v1/budgets",
      {
        query: {
          year: params.year,
          month: params.month,
          page: params.page,
          pageSize: params.pageSize,
          alertStatus: params.alertStatus,
          search: params.search,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        },
      },
    );
    return { items: data, meta };
  },

  async getById(budgetId: string): Promise<BudgetDto> {
    const { data } = await apiRequest<BudgetDto>(`/api/v1/budgets/${budgetId}`);
    return data;
  },

  async create(payload: CreateBudgetPayload): Promise<BudgetDto> {
    const { data } = await apiRequest<BudgetDto>("/api/v1/budgets", {
      method: "POST",
      body: payload,
    });
    return data;
  },

  async copyPrevious(
    payload: CopyPreviousBudgetsPayload,
  ): Promise<CopyPreviousBudgetsResponseDto> {
    const { data } = await apiRequest<CopyPreviousBudgetsResponseDto>(
      "/api/v1/budgets/copy-previous",
      {
        method: "POST",
        body: payload,
      },
    );
    return data;
  },

  async update(
    budgetId: string,
    payload: UpdateBudgetPayload,
  ): Promise<BudgetDto> {
    const { data } = await apiRequest<BudgetDto>(`/api/v1/budgets/${budgetId}`, {
      method: "PATCH",
      body: payload,
    });
    return data;
  },

  async remove(budgetId: string): Promise<void> {
    await apiRequest<void>(`/api/v1/budgets/${budgetId}`, {
      method: "DELETE",
    });
  },
};
