import { SortOrder, TransactionType } from "../../../transactions/domain/enums/transaction.enums.js";

export { SortOrder, TransactionType };

export const RecurringFrequency = {
  DAILY: "DAILY",
  WEEKLY: "WEEKLY",
  MONTHLY: "MONTHLY",
  YEARLY: "YEARLY",
} as const;

export type RecurringFrequency = (typeof RecurringFrequency)[keyof typeof RecurringFrequency];

export const RecurringTransactionStatus = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  CLOSED: "CLOSED",
} as const;

export type RecurringTransactionStatus =
  (typeof RecurringTransactionStatus)[keyof typeof RecurringTransactionStatus];

export const RecurringTransactionStatusFilter = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  CLOSED: "CLOSED",
  ALL: "ALL",
} as const;

export type RecurringTransactionStatusFilter =
  (typeof RecurringTransactionStatusFilter)[keyof typeof RecurringTransactionStatusFilter];

export const RecurringTransactionSortBy = {
  NEXT_RUN_DATE: "nextRunDate",
  AMOUNT: "amount",
  NAME: "name",
  CREATED_AT: "createdAt",
} as const;

export type RecurringTransactionSortBy =
  (typeof RecurringTransactionSortBy)[keyof typeof RecurringTransactionSortBy];
