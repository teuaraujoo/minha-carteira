import type { Budget } from "../entities/budget.entity.js";
import type {
  AutoRenewBudgetsResult,
  BudgetListQuery,
  BudgetWithUsage,
  PaginatedBudgetsResult,
} from "./budget.interfaces.js";

export interface IBudgetRepository {
  create(budget: Budget): Promise<BudgetWithUsage>;
  createMany(budgets: Budget[]): Promise<BudgetWithUsage[]>;
  findByIdAndUserId(id: string, userId: string): Promise<BudgetWithUsage | null>;
  findByUserCategoryAndCompetence(
    userId: string,
    categoryId: string,
    year: number,
    month: number,
  ): Promise<Budget | null>;
  findAllByUserAndCompetence(userId: string, year: number, month: number): Promise<BudgetWithUsage[]>;
  findManyByUserId(query: BudgetListQuery): Promise<PaginatedBudgetsResult>;
  update(budget: Budget): Promise<BudgetWithUsage>;
  deleteByIdAndUserId(id: string, userId: string): Promise<boolean>;
  autoRenewEligibleBudgetsForUser(
    userId: string,
    targetYear: number,
    targetMonth: number,
    now?: Date,
  ): Promise<AutoRenewBudgetsResult>;
  findActiveUserIdsWithPendingAutoRenewal(
    targetYear: number,
    targetMonth: number,
    limit: number,
    afterUserId?: string,
  ): Promise<string[]>;
}
