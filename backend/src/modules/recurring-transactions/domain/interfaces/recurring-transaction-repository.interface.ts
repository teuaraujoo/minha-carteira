import type { RecurringTransaction } from "../entities/recurring-transaction.entity.js";
import type {
  PaginatedRecurringTransactionsResult,
  RecurringTransactionPaginationQuery,
} from "./recurring-transaction.interfaces.js";

export interface IRecurringTransactionRepository {
  create(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction>;
  findByIdAndUserId(id: string, userId: string): Promise<RecurringTransaction | null>;
  findManyByUserId(
    query: RecurringTransactionPaginationQuery,
  ): Promise<PaginatedRecurringTransactionsResult>;
  update(recurringTransaction: RecurringTransaction): Promise<RecurringTransaction>;
  softDelete(recurringTransaction: RecurringTransaction): Promise<boolean>;
}
