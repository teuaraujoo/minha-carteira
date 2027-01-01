import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import type {
  BudgetAlertStatus,
  BudgetAlertStatusFilter,
  BudgetSortBy,
  SortOrder,
} from "../../domain/enums/budget.enums.js";
import type {
  BudgetCategorySnapshot,
  BudgetMonthSummary,
} from "../../domain/interfaces/budget.interfaces.js";

export interface CreateBudgetDto {
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  limitAmount: number;
  notes?: string | null | undefined;
  autoRenew?: boolean | undefined;
}

export interface CopyPreviousMonthBudgetsDto {
  userId: string;
  year: number;
  month: number;
}

export interface UpdateBudgetDto {
  userId: string;
  budgetId: string;
  limitAmount?: number | undefined;
  notes?: string | null | undefined;
  autoRenew?: boolean | undefined;
}

export interface ListBudgetsQueryDto {
  userId: string;
  year?: number | undefined;
  month?: number | undefined;
  page: number;
  pageSize: number;
  offset: number;
  alertStatus?: BudgetAlertStatusFilter | undefined;
  search?: string | undefined;
  sortBy?: BudgetSortBy | undefined;
  sortOrder?: SortOrder | undefined;
}

export interface GetBudgetByIdInputDto {
  userId: string;
  budgetId: string;
}

export interface DeleteBudgetInputDto {
  userId: string;
  budgetId: string;
}

export interface BudgetResponseDto {
  id: string;
  categoryId: string;
  category: BudgetCategorySnapshot;
  year: number;
  month: number;
  limitAmount: number;
  notes: string | null;
  autoRenew: boolean;
  spentAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usagePercentage: number;
  alertStatus: BudgetAlertStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ListBudgetsMetaDto extends PaginationMeta, BudgetMonthSummary {}

export interface PaginatedBudgetsResponseDto {
  items: BudgetResponseDto[];
  meta: ListBudgetsMetaDto;
}

export interface CopyPreviousMonthBudgetsResponseDto {
  sourceYear: number;
  sourceMonth: number;
  targetYear: number;
  targetMonth: number;
  copiedCount: number;
  skippedCount: number;
  items: BudgetResponseDto[];
}
