import type { TransactionResponseDto } from "../../../transactions/application/dto/transaction.dto.js";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import type {
  RecurringFrequency,
  RecurringTransactionSortBy,
  RecurringTransactionStatus,
  RecurringTransactionStatusFilter,
  SortOrder,
  TransactionType,
} from "../../domain/enums/recurring-transaction.enums.js";
import type { RecurringTransactionListSummary } from "../../domain/interfaces/recurring-transaction.interfaces.js";

export interface CreateRecurringTransactionDto {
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
}

export interface UpdateRecurringTransactionDto {
  userId: string;
  recurringId: string;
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

export interface ListRecurringTransactionsQueryDto {
  userId: string;
  page: number;
  pageSize: number;
  offset: number;
  status?: RecurringTransactionStatusFilter | undefined;
  type?: TransactionType | undefined;
  accountId?: string | undefined;
  categoryId?: string | undefined;
  frequency?: RecurringFrequency | undefined;
  search?: string | undefined;
  sortBy?: RecurringTransactionSortBy | undefined;
  sortOrder?: SortOrder | undefined;
}

export interface GetRecurringTransactionByIdInputDto {
  userId: string;
  recurringId: string;
}

export interface ChangeRecurringTransactionStatusInputDto {
  userId: string;
  recurringId: string;
}

export interface DeleteRecurringTransactionInputDto {
  userId: string;
  recurringId: string;
}

export interface ProcessRecurringTransactionNowInputDto {
  userId: string;
  recurringId: string;
}

export interface ProcessRecurringTransactionNowResponseDto {
  recurringTransaction: RecurringTransactionResponseDto;
  transaction: TransactionResponseDto;
}

export interface RecurringTransactionResponseDto {
  id: string;
  accountId: string | null;
  destinationAccountId: string | null;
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
  pendingOccurrenceDate: string | null;
  status: RecurringTransactionStatus;
  inactivatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringTransactionListMetaSummaryDto
  extends PaginationMeta,
    RecurringTransactionListSummary {}

export interface PaginatedRecurringTransactionsResponseDto {
  items: RecurringTransactionResponseDto[];
  meta: RecurringTransactionListMetaSummaryDto;
}
