import type { Transaction } from "../../../transactions/domain/entities/transaction.entity.js";
import type { RecurringTransaction } from "../entities/recurring-transaction.entity.js";
import type { TransactionType } from "../enums/recurring-transaction.enums.js";

export interface DueRecurringRuleCursor {
  id: string;
  nextRunDate: string;
}

export interface DueRecurringRuleRef {
  id: string;
  userId: string;
  nextRunDate: string;
}

export type ProcessSingleRuleStatus =
  | "PROCESSED"
  | "SKIPPED_LOCKED"
  | "SKIPPED_INACTIVE_USER"
  | "SKIPPED_MISSING_ACCOUNT"
  | "SKIPPED_INACTIVE_ACCOUNT"
  | "SKIPPED_DUPLICATE"
  | "NOT_DUE"
  | "NOT_FOUND";

export interface ProcessSingleRuleResult {
  status: ProcessSingleRuleStatus;
  recurringId: string;
  userId: string;
  recurringName: string;
  type: TransactionType;
  amount: number;
  occurrenceDatesGenerated: string[];
  lastOccurrenceDate: string | null;
  closedAfterRun: boolean;
  categoryIdUsed: string | null;
  lastTransactionId: string | null;
}

export interface ProcessRuleNowResult {
  recurringTransaction: RecurringTransaction;
  transaction: Transaction;
  usedCategoryId: string | null;
  processedOccurrenceDate: string;
}

export interface ProcessDueRecurringResult {
  referenceDate: string;
  batchesProcessed: number;
  rulesScanned: number;
  rulesProcessed: number;
  transactionsCreated: number;
  rulesClosed: number;
  rulesSkippedLocked: number;
  rulesSkippedInactiveEntity: number;
  rulesFailed: number;
}

export interface IRecurringProcessingRepository {
  findDueRuleBatch(params: {
    asOfDate: string;
    batchSize: number;
    cursor?: DueRecurringRuleCursor | undefined;
  }): Promise<DueRecurringRuleRef[]>;

  processSingleRule(params: {
    recurringId: string;
    asOfDate: string;
    maxOccurrences: number;
    now: Date;
  }): Promise<ProcessSingleRuleResult>;

  processRuleNow(params: {
    recurringId: string;
    userId: string;
    todayDate: string;
    now: Date;
  }): Promise<ProcessRuleNowResult>;

  findPendingOccurrenceDatesByRuleIds?(
    userId: string,
    recurringIds: string[],
  ): Promise<Map<string, string>>;

  recordRuleFailure?(params: {
    recurringId: string;
    errorMessage: string;
    at: Date;
  }): Promise<void>;
}
