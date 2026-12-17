import type {
  DashboardAccountRecord,
  DashboardMonthlyTypeTotal,
  DashboardPendingData,
  DashboardTransactionItemRecord,
} from "./dashboard.interfaces.js";

export interface IDashboardRepository {
  findActiveAccounts(userId: string): Promise<DashboardAccountRecord[]>;
  aggregateConfirmedMonthlyTotals(
    userId: string,
    rangeStart: Date,
    rangeEndExclusive: Date,
  ): Promise<DashboardMonthlyTypeTotal[]>;
  getPendingSummaryAndItems(
    userId: string,
    todayCivilDate: Date,
    limit: number,
  ): Promise<DashboardPendingData>;
  findRecentTransactions(
    userId: string,
    limit: number,
  ): Promise<DashboardTransactionItemRecord[]>;
}
