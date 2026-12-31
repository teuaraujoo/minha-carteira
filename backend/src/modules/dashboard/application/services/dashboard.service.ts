import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { AccountType } from "../../../accounts/domain/enums/account.enums.js";
import type { BudgetsService } from "../../../budgets/application/services/budgets.service.js";
import { BudgetSortBy, SortOrder } from "../../../budgets/domain/enums/budget.enums.js";
import { TransactionType } from "../../../transactions/domain/enums/transaction.enums.js";
import type { IDashboardRepository } from "../../domain/interfaces/dashboard-repository.interface.js";
import {
  buildCompetenceWindow,
  calculatePercentageChange,
  DASHBOARD_DEFAULT_MONTHS_WINDOW,
  formatCompetence,
  resolveDashboardCompetence,
  roundMoney,
} from "../../domain/services/dashboard-metrics.calculator.js";
import type {
  DashboardMonthlyFlowItemDto,
  DashboardResponseDto,
  GetDashboardInputDto,
} from "../dto/dashboard.dto.js";
import { DashboardMapper } from "../mappers/dashboard.mapper.js";

export const DASHBOARD_BUDGETS_LIMIT = 5;
export const DASHBOARD_PENDING_LIMIT = 6;
export const DASHBOARD_RECENT_LIMIT = 6;

export class DashboardService {
  constructor(
    private readonly dashboardRepository: IDashboardRepository,
    private readonly budgetsService: BudgetsService,
    private readonly logger: AppLogger,
    private readonly nowProvider: () => Date = () => new Date(),
  ) {}

  /** Consolida os seis blocos da tela inicial em uma única consulta autenticada por usuário. */
  async getDashboard(input: GetDashboardInputDto): Promise<DashboardResponseDto> {
    const now = this.nowProvider();
    const monthsWindow = input.months ?? DASHBOARD_DEFAULT_MONTHS_WINDOW;

    let competenceInfo;
    let window;
    try {
      competenceInfo = resolveDashboardCompetence(input.competence, now);
      window = buildCompetenceWindow(competenceInfo.year, competenceInfo.month, monthsWindow);
    } catch (error) {
      throw mapDashboardDomainError(error);
    }

    const todayCivilDate = now.toISOString().slice(0, 10);
    const todayDateUtc = new Date(`${todayCivilDate}T00:00:00.000Z`);

    const [accounts, monthlyTotals, pendingTransactions, recentTransactions, budgets] =
      await Promise.all([
        this.dashboardRepository.findActiveAccounts(input.userId),
        this.dashboardRepository.aggregateConfirmedMonthlyTotals(
          input.userId,
          window.rangeStart,
          window.rangeEndExclusive,
        ),
        this.dashboardRepository.getPendingSummaryAndItems(
          input.userId,
          todayDateUtc,
          DASHBOARD_PENDING_LIMIT,
        ),
        this.dashboardRepository.findRecentTransactions(input.userId, DASHBOARD_RECENT_LIMIT),
        this.budgetsService.listBudgets({
          userId: input.userId,
          year: competenceInfo.year,
          month: competenceInfo.month,
          page: 1,
          pageSize: DASHBOARD_BUDGETS_LIMIT,
          offset: 0,
          sortBy: BudgetSortBy.USAGE_PERCENTAGE,
          sortOrder: SortOrder.DESC,
        }),
      ]);

    const totalsByCompetence = new Map<string, { income: number; expense: number }>();
    for (const row of monthlyTotals) {
      const key = formatCompetence(row.year, row.month);
      const current = totalsByCompetence.get(key) ?? { income: 0, expense: 0 };
      if (row.type === TransactionType.INCOME) {
        current.income = roundMoney(current.income + row.total);
      } else if (row.type === TransactionType.EXPENSE) {
        current.expense = roundMoney(current.expense + row.total);
      }
      totalsByCompetence.set(key, current);
    }

    const monthlyFlow: DashboardMonthlyFlowItemDto[] = window.slots.map((slot) => {
      const totals = totalsByCompetence.get(slot.competence) ?? { income: 0, expense: 0 };
      return {
        competence: slot.competence,
        year: slot.year,
        month: slot.month,
        income: totals.income,
        expense: totals.expense,
        result: roundMoney(totals.income - totals.expense),
      };
    });

    const currentTotals = totalsByCompetence.get(competenceInfo.competence) ?? {
      income: 0,
      expense: 0,
    };
    const previousTotals = totalsByCompetence.get(competenceInfo.previousCompetence) ?? {
      income: 0,
      expense: 0,
    };

    const nonInvestmentAccounts = accounts.filter(
      (account) => account.type !== AccountType.INVESTMENT,
    );
    const investmentAccounts = accounts.filter(
      (account) => account.type === AccountType.INVESTMENT,
    );

    const consolidatedBalance = nonInvestmentAccounts.reduce(
      (sum, account) => roundMoney(sum + account.currentBalance),
      0,
    );
    const investmentsBalance = investmentAccounts.reduce(
      (sum, account) => roundMoney(sum + account.currentBalance),
      0,
    );

    const summary = {
      consolidatedBalance,
      consolidatedAccountsCount: nonInvestmentAccounts.length,
      investmentsBalance,
      investmentAccountsCount: investmentAccounts.length,
      activeAccountsCount: accounts.length,
      monthlyIncome: currentTotals.income,
      previousMonthlyIncome: previousTotals.income,
      incomeChangePercentage: calculatePercentageChange(
        currentTotals.income,
        previousTotals.income,
      ),
      monthlyExpense: currentTotals.expense,
      previousMonthlyExpense: previousTotals.expense,
      expenseChangePercentage: calculatePercentageChange(
        currentTotals.expense,
        previousTotals.expense,
      ),
      monthlyResult: roundMoney(currentTotals.income - currentTotals.expense),
    };

    this.logger.debug({
      event: "dashboard.queried",
      module: "dashboard",
      message: "Dashboard financeiro consultado.",
      context: {
        userId: input.userId,
        operation: "getDashboard",
      },
    });

    return DashboardMapper.toResponseDto({
      competenceInfo,
      monthsWindow,
      todayCivilDate,
      summary,
      monthlyFlow,
      accounts,
      budgets,
      pendingTransactions,
      recentTransactions,
    });
  }
}

function mapDashboardDomainError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof TypeError || error instanceof RangeError) {
    return new AppError({
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message: error.message,
      cause: error,
    });
  }
  throw error;
}
