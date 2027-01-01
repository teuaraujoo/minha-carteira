import type { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import { Budget } from "../../domain/entities/budget.entity.js";
import type {
  BudgetCategorySnapshot,
  BudgetWithUsage,
} from "../../domain/interfaces/budget.interfaces.js";
import type { BudgetResponseDto } from "../dto/budget.dto.js";

export interface BudgetCategoryRecord {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  status: string;
  isDefault: boolean;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  categoryId: string;
  year: number;
  month: number;
  limitAmount: unknown;
  notes: string | null;
  autoRenew?: boolean | undefined;
  autoRenewedToCompetence?: string | null | undefined;
  createdAt: Date;
  updatedAt: Date;
  category?: BudgetCategoryRecord | undefined;
}

/** Converte registros Prisma para a entidade Budget e de BudgetWithUsage para DTO HTTP. */
export class BudgetMapper {
  static toEntity(record: BudgetRecord): Budget {
    return new Budget({
      id: record.id,
      userId: record.userId,
      categoryId: record.categoryId,
      year: record.year,
      month: record.month,
      limitAmount: decimalToPositiveNumber(record.limitAmount),
      notes: record.notes,
      autoRenew: record.autoRenew ?? false,
      autoRenewedToCompetence: record.autoRenewedToCompetence ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toCategorySnapshot(record: BudgetCategoryRecord): BudgetCategorySnapshot {
    return {
      id: record.id,
      name: record.name,
      color: record.color,
      icon: record.icon,
      status: record.status as CategoryStatus,
      isDefault: record.isDefault,
    };
  }

  static toDto(entry: BudgetWithUsage): BudgetResponseDto {
    const { budget, category, metrics } = entry;
    return {
      id: budget.id,
      categoryId: budget.categoryId,
      category: { ...category },
      year: budget.year,
      month: budget.month,
      limitAmount: budget.limitAmount,
      notes: budget.notes,
      autoRenew: budget.autoRenew,
      spentAmount: metrics.spentAmount,
      pendingAmount: metrics.pendingAmount,
      remainingAmount: metrics.remainingAmount,
      usagePercentage: metrics.usagePercentage,
      alertStatus: metrics.alertStatus,
      createdAt: budget.createdAt.toISOString(),
      updatedAt: budget.updatedAt.toISOString(),
    };
  }
}

export const toBudgetResponseDto = BudgetMapper.toDto;

export function decimalToNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") {
    return Number.isFinite(value) ? Number(value.toFixed(2)) : 0;
  }
  const numeric = Number(String(value));
  if (!Number.isFinite(numeric)) {
    throw new RangeError("Valor decimal inválido retornado pelo banco de dados.");
  }
  return Number(numeric.toFixed(2));
}

function decimalToPositiveNumber(value: unknown): number {
  const numeric = Number(String(value));
  if (!Number.isFinite(numeric)) {
    throw new RangeError("Valor decimal inválido retornado pelo banco de dados.");
  }
  return Number(numeric.toFixed(2));
}
