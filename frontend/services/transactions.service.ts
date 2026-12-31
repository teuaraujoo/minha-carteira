"use client";

import { apiRequest } from "@/services/api-client";

export type TransactionKind = "INCOME" | "EXPENSE" | "TRANSFER";
export type TransactionStatus = "CONFIRMED" | "PENDING";
export type TransactionSortBy = "transactionDate" | "amount" | "createdAt";
export type SortOrder = "asc" | "desc";
export type LinkedContributionTargetType = "GOAL" | "GROUP";

export interface LinkedContributionImpactDto {
  targetType: LinkedContributionTargetType;
  contributionId: string;
  targetId: string;
  targetName: string;
  targetStatus: string;
  amount: number;
  alreadyReversed: boolean;
  goalRemainsCompleted: boolean;
}

export interface TransactionDeletionImpactDto {
  transactionId: string;
  hasLinkedContribution: boolean;
  canDelete: boolean;
  blockReason: string | null;
  linkedContribution: LinkedContributionImpactDto | null;
}

export interface TransactionDto {
  id: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  recurringTransactionId: string | null;
  recurrenceOccurrenceDate: string | null;
  description: string;
  amount: number;
  type: TransactionKind;
  status: TransactionStatus;
  transactionDate: string;
  notes: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionListMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  totalIncome: number;
  totalExpense: number;
  netResult: number;
  pendingIncomeAmount: number;
  pendingIncomeCount: number;
}

export interface ListTransactionsParams {
  page?: number;
  pageSize?: number;
  status?: TransactionStatus;
  type?: TransactionKind;
  accountId?: string;
  categoryId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: TransactionSortBy;
  sortOrder?: SortOrder;
}

export interface CreateTransactionPayload {
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  description: string;
  amount: number;
  type: TransactionKind;
  status?: TransactionStatus;
  transactionDate: string;
  notes?: string | null;
}

export const transactionsService = {
  async listTransactions(params: ListTransactionsParams = {}) {
    const { data, meta } = await apiRequest<
      TransactionDto[],
      TransactionListMetaDto
    >("/api/v1/transactions", {
      query: {
        page: params.page,
        pageSize: params.pageSize,
        status: params.status,
        type: params.type,
        accountId: params.accountId,
        categoryId: params.categoryId,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        search: params.search,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
      },
    });
    return { items: data, meta };
  },

  async getTransactionById(transactionId: string): Promise<TransactionDto> {
    const { data } = await apiRequest<TransactionDto>(
      `/api/v1/transactions/${encodeURIComponent(transactionId)}`,
    );
    return data;
  },

  async getDeletionImpact(transactionId: string): Promise<TransactionDeletionImpactDto> {
    const { data } = await apiRequest<TransactionDeletionImpactDto>(
      `/api/v1/transactions/${encodeURIComponent(transactionId)}/deletion-impact`,
    );
    return data;
  },

  async createTransaction(
    payload: CreateTransactionPayload,
  ): Promise<TransactionDto> {
    const { data } = await apiRequest<TransactionDto>("/api/v1/transactions", {
      method: "POST",
      body: payload,
    });
    return data;
  },

  async confirmTransaction(transactionId: string): Promise<TransactionDto> {
    const { data } = await apiRequest<TransactionDto>(
      `/api/v1/transactions/${encodeURIComponent(transactionId)}/confirm`,
      { method: "PATCH" },
    );
    return data;
  },

  async deleteTransaction(transactionId: string): Promise<void> {
    await apiRequest<void>(
      `/api/v1/transactions/${encodeURIComponent(transactionId)}`,
      {
        method: "DELETE",
      },
    );
  },
};
