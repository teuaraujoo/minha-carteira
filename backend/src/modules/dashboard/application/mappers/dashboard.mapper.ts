import type { PaginatedBudgetsResponseDto } from "../../../budgets/application/dto/budget.dto.js";
import type {
  DashboardAccountRecord,
  DashboardCompetenceInfo,
  DashboardPendingData,
  DashboardTransactionItemRecord,
} from "../../domain/interfaces/dashboard.interfaces.js";
import {
  classifyPendingDueState,
  roundMoney,
} from "../../domain/services/dashboard-metrics.calculator.js";
import type {
  DashboardMonthlyFlowItemDto,
  DashboardResponseDto,
  DashboardSummaryDto,
} from "../dto/dashboard.dto.js";

export interface DashboardMapperInput {
  competenceInfo: DashboardCompetenceInfo;
  monthsWindow: number;
  todayCivilDate: string;
  summary: DashboardSummaryDto;
  monthlyFlow: DashboardMonthlyFlowItemDto[];
  accounts: DashboardAccountRecord[];
  budgets: PaginatedBudgetsResponseDto;
  pendingTransactions: DashboardPendingData;
  recentTransactions: DashboardTransactionItemRecord[];
}

/** Converte os dados agregados dos módulos em um contrato único de resposta para o dashboard. */
export class DashboardMapper {
  static toResponseDto(input: DashboardMapperInput): DashboardResponseDto {
    const { competenceInfo, budgets, pendingTransactions, todayCivilDate } = input;

    return {
      competence: competenceInfo.competence,
      previousCompetence: competenceInfo.previousCompetence,
      monthsWindow: input.monthsWindow,
      summary: input.summary,
      monthlyFlow: input.monthlyFlow,
      accounts: input.accounts.map((account) => ({
        id: account.id,
        name: account.name,
        type: account.type,
        institution: account.institution,
        color: account.color,
        currentBalance: roundMoney(account.currentBalance),
      })),
      budgets: {
        year: competenceInfo.year,
        month: competenceInfo.month,
        summary: {
          totalBudgets: budgets.meta.total,
          totalLimit: budgets.meta.totalLimit,
          totalSpent: budgets.meta.totalSpent,
          totalPending: budgets.meta.totalPending,
          totalRemaining: budgets.meta.totalRemaining,
          overallPercentage: budgets.meta.overallPercentage,
          onTrackCount: budgets.meta.onTrackCount,
          warningCount: budgets.meta.warningCount,
          exceededCount: budgets.meta.exceededCount,
        },
        items: budgets.items.map((item) => ({
          id: item.id,
          categoryId: item.categoryId,
          categoryName: item.category.name,
          categoryColor: item.category.color,
          categoryIcon: item.category.icon,
          limitAmount: item.limitAmount,
          spentAmount: item.spentAmount,
          pendingAmount: item.pendingAmount,
          remainingAmount: item.remainingAmount,
          usagePercentage: item.usagePercentage,
          alertStatus: item.alertStatus,
        })),
      },
      pendingTransactions: {
        totalCount: pendingTransactions.totalCount,
        overdueCount: pendingTransactions.overdueCount,
        totalPendingIncome: roundMoney(pendingTransactions.totalPendingIncome),
        totalPendingExpense: roundMoney(pendingTransactions.totalPendingExpense),
        items: pendingTransactions.items.map((item) => ({
          id: item.id,
          description: item.description,
          amount: roundMoney(item.amount),
          type: item.type,
          transactionDate: item.transactionDate,
          dueState: classifyPendingDueState(item.transactionDate, todayCivilDate),
          accountId: item.accountId,
          accountName: item.accountName,
          destinationAccountId: item.destinationAccountId ?? null,
          destinationAccountName: item.destinationAccountName ?? null,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          categoryColor: item.categoryColor,
          recurringTransactionId: item.recurringTransactionId,
          recurrenceOccurrenceDate: item.recurrenceOccurrenceDate,
        })),
      },
      recentTransactions: input.recentTransactions.map((item) => ({
        id: item.id,
        description: item.description,
        amount: roundMoney(item.amount),
        type: item.type,
        status: item.status,
        transactionDate: item.transactionDate,
        accountId: item.accountId,
        accountName: item.accountName,
        destinationAccountId: item.destinationAccountId ?? null,
        destinationAccountName: item.destinationAccountName ?? null,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        categoryColor: item.categoryColor,
        recurringTransactionId: item.recurringTransactionId,
        recurrenceOccurrenceDate: item.recurrenceOccurrenceDate,
      })),
    };
  }
}

export const toDashboardResponseDto = DashboardMapper.toResponseDto;
