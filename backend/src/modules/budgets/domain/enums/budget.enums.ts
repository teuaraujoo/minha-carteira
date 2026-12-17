import { SortOrder } from "../../../transactions/domain/enums/transaction.enums.js";

export { SortOrder };

export const BudgetAlertStatus = {
  ON_TRACK: "ON_TRACK",
  WARNING: "WARNING",
  EXCEEDED: "EXCEEDED",
} as const;

export type BudgetAlertStatus = (typeof BudgetAlertStatus)[keyof typeof BudgetAlertStatus];

export const BudgetAlertStatusFilter = {
  ON_TRACK: "ON_TRACK",
  WARNING: "WARNING",
  EXCEEDED: "EXCEEDED",
  ALL: "ALL",
} as const;

export type BudgetAlertStatusFilter =
  (typeof BudgetAlertStatusFilter)[keyof typeof BudgetAlertStatusFilter];

export const BudgetSortBy = {
  USAGE_PERCENTAGE: "usagePercentage",
  LIMIT_AMOUNT: "limitAmount",
  SPENT_AMOUNT: "spentAmount",
  CATEGORY_NAME: "categoryName",
  CREATED_AT: "createdAt",
} as const;

export type BudgetSortBy = (typeof BudgetSortBy)[keyof typeof BudgetSortBy];
