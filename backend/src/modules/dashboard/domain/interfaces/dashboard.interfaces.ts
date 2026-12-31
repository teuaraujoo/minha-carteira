import type { AccountType } from "../../../accounts/domain/enums/account.enums.js";
import type {
  TransactionStatus,
  TransactionType,
} from "../../../transactions/domain/enums/transaction.enums.js";

export interface DashboardCompetenceInfo {
  year: number;
  month: number;
  competence: string;
  previousYear: number;
  previousMonth: number;
  previousCompetence: string;
}

export interface DashboardCompetenceSlot {
  competence: string;
  year: number;
  month: number;
}

export interface DashboardCompetenceWindow {
  slots: DashboardCompetenceSlot[];
  rangeStart: Date;
  rangeEndExclusive: Date;
}

export interface DashboardAccountRecord {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  color: string | null;
  currentBalance: number;
}

export interface DashboardMonthlyTypeTotal {
  year: number;
  month: number;
  type: TransactionType;
  total: number;
}

export interface DashboardTransactionItemRecord {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  status: TransactionStatus;
  transactionDate: string;
  accountId: string;
  accountName: string;
  destinationAccountId?: string | null | undefined;
  destinationAccountName?: string | null | undefined;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  recurringTransactionId: string | null;
  recurrenceOccurrenceDate: string | null;
}

export interface DashboardPendingData {
  totalCount: number;
  overdueCount: number;
  totalPendingIncome: number;
  totalPendingExpense: number;
  items: DashboardTransactionItemRecord[];
}
