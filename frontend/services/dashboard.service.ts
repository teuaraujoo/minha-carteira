"use client";

import type { AccountType } from "@/components/accounts/account-catalog";
import type { BudgetAlertStatus } from "@/services/budgets.service";
import type {
  TransactionKind,
  TransactionStatus,
} from "@/services/transactions.service";
import { apiRequest } from "@/services/api-client";

export type DashboardPendingDueState = "OVERDUE" | "TODAY" | "UPCOMING";

export interface DashboardSummaryDto {
  consolidatedBalance: number;
  consolidatedAccountsCount: number;
  investmentsBalance: number;
  investmentAccountsCount: number;
  activeAccountsCount: number;
  monthlyIncome: number;
  previousMonthlyIncome: number;
  incomeChangePercentage: number | null;
  monthlyExpense: number;
  previousMonthlyExpense: number;
  expenseChangePercentage: number | null;
  monthlyResult: number;
}

export interface DashboardMonthlyFlowItemDto {
  competence: string;
  year: number;
  month: number;
  income: number;
  expense: number;
  result: number;
}

export interface DashboardAccountItemDto {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  color: string | null;
  currentBalance: number;
}

export interface DashboardBudgetsSummaryDto {
  totalBudgets: number;
  totalLimit: number;
  totalSpent: number;
  totalPending: number;
  totalRemaining: number;
  overallPercentage: number;
  onTrackCount: number;
  warningCount: number;
  exceededCount: number;
}

export interface DashboardBudgetItemDto {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string | null;
  categoryIcon: string | null;
  limitAmount: number;
  spentAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usagePercentage: number;
  alertStatus: BudgetAlertStatus;
}

export interface DashboardBudgetsBlockDto {
  year: number;
  month: number;
  summary: DashboardBudgetsSummaryDto;
  items: DashboardBudgetItemDto[];
}

export interface DashboardPendingItemDto {
  id: string;
  description: string;
  amount: number;
  type: TransactionKind;
  transactionDate: string;
  dueState: DashboardPendingDueState;
  accountId: string;
  accountName: string;
  destinationAccountId?: string | null;
  destinationAccountName?: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  recurringTransactionId: string | null;
  recurrenceOccurrenceDate: string | null;
}

export interface DashboardPendingBlockDto {
  totalCount: number;
  overdueCount: number;
  totalPendingIncome: number;
  totalPendingExpense: number;
  items: DashboardPendingItemDto[];
}

export interface DashboardRecentTransactionItemDto {
  id: string;
  description: string;
  amount: number;
  type: TransactionKind;
  status: TransactionStatus;
  transactionDate: string;
  accountId: string;
  accountName: string;
  destinationAccountId?: string | null;
  destinationAccountName?: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  recurringTransactionId: string | null;
  recurrenceOccurrenceDate: string | null;
}

export interface DashboardResponseDto {
  competence: string;
  previousCompetence: string;
  monthsWindow: number;
  summary: DashboardSummaryDto;
  monthlyFlow: DashboardMonthlyFlowItemDto[];
  accounts: DashboardAccountItemDto[];
  budgets: DashboardBudgetsBlockDto;
  pendingTransactions: DashboardPendingBlockDto;
  recentTransactions: DashboardRecentTransactionItemDto[];
}

export interface GetDashboardParams {
  competence?: string;
  months?: number;
}

export const dashboardService = {
  async getDashboard(params: GetDashboardParams = {}): Promise<DashboardResponseDto> {
    const { data } = await apiRequest<DashboardResponseDto>("/api/v1/dashboard", {
      query: {
        competence: params.competence,
        months: params.months ?? 6,
      },
    });
    return data;
  },
};
