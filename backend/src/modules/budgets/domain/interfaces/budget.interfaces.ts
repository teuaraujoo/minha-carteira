import type { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { Budget } from "../entities/budget.entity.js";
import type { BudgetAlertStatus, BudgetSortBy, SortOrder } from "../enums/budget.enums.js";

export interface BudgetProps {
  id: string;
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  limitAmount: number;
  notes: string | null;
  autoRenew: boolean;
  autoRenewedToCompetence: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateBudgetProps {
  id?: string | undefined;
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  limitAmount: number;
  notes?: string | null | undefined;
  autoRenew?: boolean | undefined;
  autoRenewedToCompetence?: string | null | undefined;
  now?: Date | undefined;
}

export interface UpdateBudgetDetailsProps {
  limitAmount?: number | undefined;
  notes?: string | null | undefined;
  autoRenew?: boolean | undefined;
}

export interface AutoRenewBudgetsResult {
  createdCount: number;
  markedSourceCount: number;
}

export interface BatchAutoRenewBudgetsResult {
  targetCompetence: string;
  processedUsers: number;
  createdCount: number;
  markedSourceCount: number;
  failedUsers: number;
}

export interface BudgetCategorySnapshot {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  status: CategoryStatus;
  isDefault: boolean;
}

export interface CalculatedBudgetMetrics {
  spentAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usagePercentage: number;
  alertStatus: BudgetAlertStatus;
}

export interface BudgetWithUsage {
  budget: Budget;
  category: BudgetCategorySnapshot;
  metrics: CalculatedBudgetMetrics;
}

export interface BudgetMonthSummary {
  year: number;
  month: number;
  totalLimit: number;
  totalSpent: number;
  totalPending: number;
  totalRemaining: number;
  overallPercentage: number;
  onTrackCount: number;
  warningCount: number;
  exceededCount: number;
}

export interface BudgetListQuery {
  userId: string;
  year: number;
  month: number;
  page: number;
  pageSize: number;
  offset: number;
  alertStatus?: BudgetAlertStatus | undefined;
  search?: string | undefined;
  sortBy: BudgetSortBy;
  sortOrder: SortOrder;
}

export interface PaginatedBudgetsResult {
  items: BudgetWithUsage[];
  total: number;
  summary: BudgetMonthSummary;
}
