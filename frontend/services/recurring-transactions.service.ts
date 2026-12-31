"use client";

import { apiRequest } from "@/services/api-client";
import type { TransactionDto } from "@/services/transactions.service";

export type RecurringTransactionType = "INCOME" | "EXPENSE" | "TRANSFER";
export type RecurringFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
export type RecurringTransactionStatus = "ACTIVE" | "INACTIVE" | "CLOSED";
export type RecurringTransactionStatusFilter =
  | RecurringTransactionStatus
  | "ALL";
export type RecurringTransactionSortBy =
  | "nextRunDate"
  | "amount"
  | "name"
  | "createdAt";
export type RecurringSortOrder = "asc" | "desc";

export interface RecurringTransactionDto {
  id: string;
  accountId: string | null;
  destinationAccountId?: string | null;
  categoryId: string | null;
  name: string;
  description: string | null;
  amount: number;
  type: RecurringTransactionType;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  pendingOccurrenceDate?: string | null;
  status: RecurringTransactionStatus;
  inactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListRecurringTransactionsMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  activeCount: number;
  inactiveCount: number;
  closedCount: number;
  totalActiveIncome: number;
  totalActiveExpense: number;
}

export interface ProcessRecurringTransactionNowResult {
  recurringTransaction: RecurringTransactionDto;
  transaction: TransactionDto;
}

export interface ListRecurringTransactionsParams {
  page?: number;
  pageSize?: number;
  status?: RecurringTransactionStatusFilter;
  type?: RecurringTransactionType;
  accountId?: string;
  categoryId?: string;
  frequency?: RecurringFrequency;
  search?: string;
  sortBy?: RecurringTransactionSortBy;
  sortOrder?: RecurringSortOrder;
}

export interface CreateRecurringTransactionPayload {
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  name: string;
  description?: string | null;
  amount: number;
  type: RecurringTransactionType;
  frequency: RecurringFrequency;
  interval?: number;
  startDate: string;
  endDate?: string | null;
}

export interface UpdateRecurringTransactionPayload {
  accountId?: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  name?: string;
  description?: string | null;
  amount?: number;
  type?: RecurringTransactionType;
  frequency?: RecurringFrequency;
  interval?: number;
  startDate?: string;
  endDate?: string | null;
  nextRunDate?: string;
}

export const recurringTransactionsService = {
  async list(params: ListRecurringTransactionsParams = {}) {
    const { data, meta } = await apiRequest<
      RecurringTransactionDto[],
      ListRecurringTransactionsMetaDto
    >("/api/v1/recurring-transactions", {
      query: {
        page: params.page,
        pageSize: params.pageSize,
        status: params.status,
        type: params.type,
        accountId: params.accountId,
        categoryId: params.categoryId,
        frequency: params.frequency,
        search: params.search,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      },
    });
    return { items: data, meta };
  },

  async getById(recurringId: string): Promise<RecurringTransactionDto> {
    const { data } = await apiRequest<RecurringTransactionDto>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}`,
    );
    return data;
  },

  async create(
    payload: CreateRecurringTransactionPayload,
  ): Promise<RecurringTransactionDto> {
    const { data } = await apiRequest<RecurringTransactionDto>(
      "/api/v1/recurring-transactions",
      {
        method: "POST",
        body: payload,
      },
    );
    return data;
  },

  async update(
    recurringId: string,
    payload: UpdateRecurringTransactionPayload,
  ): Promise<RecurringTransactionDto> {
    const { data } = await apiRequest<RecurringTransactionDto>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}`,
      {
        method: "PATCH",
        body: payload,
      },
    );
    return data;
  },

  async deactivate(recurringId: string): Promise<RecurringTransactionDto> {
    const { data } = await apiRequest<RecurringTransactionDto>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}/deactivate`,
      { method: "PATCH" },
    );
    return data;
  },

  async reactivate(recurringId: string): Promise<RecurringTransactionDto> {
    const { data } = await apiRequest<RecurringTransactionDto>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}/reactivate`,
      { method: "PATCH" },
    );
    return data;
  },

  async processNow(
    recurringId: string,
  ): Promise<ProcessRecurringTransactionNowResult> {
    const { data } = await apiRequest<ProcessRecurringTransactionNowResult>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}/process-now`,
      { method: "POST" },
    );
    return data;
  },

  async remove(recurringId: string): Promise<void> {
    await apiRequest<void>(
      `/api/v1/recurring-transactions/${encodeURIComponent(recurringId)}`,
      {
        method: "DELETE",
      },
    );
  },
};
