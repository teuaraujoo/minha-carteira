import type { RecurringTransaction } from "../entities/recurring-transaction.entity.js";
import type {
  RecurringFrequency,
  RecurringTransactionSortBy,
  RecurringTransactionStatus,
  SortOrder,
  TransactionType,
} from "../enums/recurring-transaction.enums.js";

export interface RecurringTransactionProps {
  id: string;
  userId: string;
  accountId: string | null;
  destinationAccountId?: string | null | undefined;
  categoryId: string | null;
  name: string;
  description: string | null;
  amount: number;
  type: TransactionType;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  status: RecurringTransactionStatus;
  inactivatedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRecurringTransactionProps {
  id?: string | undefined;
  userId: string;
  accountId: string;
  destinationAccountId?: string | null | undefined;
  categoryId?: string | null | undefined;
  name: string;
  description?: string | null | undefined;
  amount: number;
  type: TransactionType;
  frequency: RecurringFrequency;
  interval?: number | undefined;
  startDate: string;
  endDate?: string | null | undefined;
  now?: Date | undefined;
}

export interface UpdateRecurringTransactionDetailsProps {
  accountId?: string | undefined;
  destinationAccountId?: string | null | undefined;
  categoryId?: string | null | undefined;
  name?: string | undefined;
  description?: string | null | undefined;
  amount?: number | undefined;
  type?: TransactionType | undefined;
  frequency?: RecurringFrequency | undefined;
  interval?: number | undefined;
  startDate?: string | undefined;
  endDate?: string | null | undefined;
  nextRunDate?: string | undefined;
}

export interface RecurringTransactionFilter {
  userId: string;
  status?: RecurringTransactionStatus | undefined;
  type?: TransactionType | undefined;
  accountId?: string | undefined;
  categoryId?: string | undefined;
  frequency?: RecurringFrequency | undefined;
  search?: string | undefined;
}

export interface RecurringTransactionPaginationQuery extends RecurringTransactionFilter {
  page: number;
  pageSize: number;
  offset: number;
  sortBy: RecurringTransactionSortBy;
  sortOrder: SortOrder;
}

export interface RecurringTransactionListSummary {
  activeCount: number;
  inactiveCount: number;
  closedCount: number;
  totalActiveIncome: number;
  totalActiveExpense: number;
}

export interface PaginatedRecurringTransactionsResult {
  items: RecurringTransaction[];
  total: number;
  summary: RecurringTransactionListSummary;
}
