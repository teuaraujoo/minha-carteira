import { randomUUID } from "node:crypto";
import { BudgetAlertStatus } from "../enums/budget.enums.js";
import type {
  BudgetProps,
  CalculatedBudgetMetrics,
  CreateBudgetProps,
  UpdateBudgetDetailsProps,
} from "../interfaces/budget.interfaces.js";

export const MIN_BUDGET_YEAR = 2000;
export const MAX_BUDGET_YEAR = 2100;
export const MIN_BUDGET_MONTH = 1;
export const MAX_BUDGET_MONTH = 12;
export const MAX_BUDGET_LIMIT_AMOUNT = 999_999_999_999.99;
export const MAX_BUDGET_NOTES_LENGTH = 300;
export const BUDGET_WARNING_THRESHOLD_PERCENT = 80;

/** Calcula o consumo, saldo restante, percentual e status de alerta de um orçamento. */
export function calculateBudgetMetrics(
  limitAmount: number,
  spentAmount: number,
  pendingAmount: number,
): CalculatedBudgetMetrics {
  const safeLimit = validatePositiveCurrencyAmount(limitAmount);
  const safeSpent = normalizeNonNegativeCurrencyAmount(spentAmount);
  const safePending = normalizeNonNegativeCurrencyAmount(pendingAmount);
  const remainingAmount = roundCurrency(safeLimit - safeSpent);
  const usagePercentage = Number(((safeSpent / safeLimit) * 100).toFixed(1));

  let alertStatus: BudgetAlertStatus = BudgetAlertStatus.ON_TRACK;
  if (usagePercentage >= 100) {
    alertStatus = BudgetAlertStatus.EXCEEDED;
  } else if (usagePercentage >= BUDGET_WARNING_THRESHOLD_PERCENT) {
    alertStatus = BudgetAlertStatus.WARNING;
  }

  return {
    spentAmount: safeSpent,
    pendingAmount: safePending,
    remainingAmount,
    usagePercentage,
    alertStatus,
  };
}

/** Retorna a competência imediatamente anterior (ex.: 01/2027 -> 12/2026). */
export function getPreviousCompetence(year: number, month: number): { year: number; month: number } {
  const validYear = validateBudgetYear(year);
  const validMonth = validateBudgetMonth(month);
  if (validMonth === 1) {
    const previousYear = validYear - 1;
    validateBudgetYear(previousYear);
    return { year: previousYear, month: 12 };
  }
  return { year: validYear, month: validMonth - 1 };
}

export class Budget {
  private readonly budgetId: string;
  private readonly budgetUserId: string;
  private readonly budgetCategoryId: string;
  private readonly budgetYear: number;
  private readonly budgetMonth: number;
  private budgetLimitAmount: number;
  private budgetNotes: string | null;
  private readonly budgetCreatedAt: Date;
  private budgetUpdatedAt: Date;

  constructor(props: BudgetProps) {
    this.budgetId = validateRequiredText(props.id, "ID do orçamento");
    this.budgetUserId = validateRequiredText(props.userId, "ID do usuário");
    this.budgetCategoryId = validateRequiredText(props.categoryId, "ID da categoria");
    this.budgetYear = validateBudgetYear(props.year);
    this.budgetMonth = validateBudgetMonth(props.month);
    this.budgetLimitAmount = validatePositiveCurrencyAmount(props.limitAmount);
    this.budgetNotes = normalizeOptionalNotes(props.notes);
    this.budgetCreatedAt = copyValidDate(props.createdAt, "createdAt");
    this.budgetUpdatedAt = copyValidDate(props.updatedAt, "updatedAt");

    if (this.budgetUpdatedAt < this.budgetCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }
  }

  static create(props: CreateBudgetProps): Budget {
    const now = copyValidDate(props.now ?? new Date(), "data de criação");
    return new Budget({
      id: props.id ?? randomUUID(),
      userId: props.userId,
      categoryId: props.categoryId,
      year: props.year,
      month: props.month,
      limitAmount: props.limitAmount,
      notes: props.notes ?? null,
      createdAt: now,
      updatedAt: now,
    });
  }

  get id(): string { return this.budgetId; }
  get userId(): string { return this.budgetUserId; }
  get categoryId(): string { return this.budgetCategoryId; }
  get year(): number { return this.budgetYear; }
  get month(): number { return this.budgetMonth; }
  get limitAmount(): number { return this.budgetLimitAmount; }
  get notes(): string | null { return this.budgetNotes; }
  get createdAt(): Date { return new Date(this.budgetCreatedAt.getTime()); }
  get updatedAt(): Date { return new Date(this.budgetUpdatedAt.getTime()); }

  /** Atualiza exclusivamente o limite mensal e/ou observações do orçamento. */
  updateDetails(props: UpdateBudgetDetailsProps, updatedAt: Date = new Date()): void {
    const nextUpdatedAt = copyValidDate(updatedAt, "updatedAt");
    if (nextUpdatedAt < this.budgetCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }

    const nextLimitAmount =
      props.limitAmount !== undefined
        ? validatePositiveCurrencyAmount(props.limitAmount)
        : this.budgetLimitAmount;
    const nextNotes =
      props.notes !== undefined
        ? normalizeOptionalNotes(props.notes)
        : this.budgetNotes;

    this.budgetLimitAmount = nextLimitAmount;
    this.budgetNotes = nextNotes;
    this.budgetUpdatedAt = nextUpdatedAt;
  }

  toJSON(): BudgetProps {
    return {
      id: this.budgetId,
      userId: this.budgetUserId,
      categoryId: this.budgetCategoryId,
      year: this.budgetYear,
      month: this.budgetMonth,
      limitAmount: this.budgetLimitAmount,
      notes: this.budgetNotes,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

export function roundCurrency(value: number): number {
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return Number(normalized.toFixed(2));
}

function validateRequiredText(value: string, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${field} é obrigatório.`);
  }
  return value.trim();
}

export function validateBudgetYear(value: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new TypeError("O ano da competência deve ser um número inteiro.");
  }
  if (value < MIN_BUDGET_YEAR || value > MAX_BUDGET_YEAR) {
    throw new RangeError(
      `O ano da competência deve estar entre ${MIN_BUDGET_YEAR} e ${MAX_BUDGET_YEAR}.`,
    );
  }
  return value;
}

export function validateBudgetMonth(value: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new TypeError("O mês da competência deve ser um número inteiro.");
  }
  if (value < MIN_BUDGET_MONTH || value > MAX_BUDGET_MONTH) {
    throw new RangeError(
      `O mês da competência deve estar entre ${MIN_BUDGET_MONTH} e ${MAX_BUDGET_MONTH}.`,
    );
  }
  return value;
}

function validatePositiveCurrencyAmount(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError("O limite do orçamento deve ser um número válido.");
  }
  if (value <= 0) {
    throw new RangeError("O limite do orçamento deve ser maior que zero.");
  }
  if (value > MAX_BUDGET_LIMIT_AMOUNT) {
    throw new RangeError("O limite do orçamento excede o limite máximo permitido.");
  }
  if (Number(value.toFixed(2)) !== value) {
    throw new RangeError("O limite do orçamento deve possuir no máximo 2 casas decimais.");
  }
  return Number(value.toFixed(2));
}

function normalizeNonNegativeCurrencyAmount(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return roundCurrency(value);
}

function normalizeOptionalNotes(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError("A observação do orçamento deve ser um texto.");
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > MAX_BUDGET_NOTES_LENGTH) {
    throw new RangeError(
      `A observação do orçamento deve possuir no máximo ${MAX_BUDGET_NOTES_LENGTH} caracteres.`,
    );
  }
  return trimmed;
}

function copyValidDate(value: Date, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TypeError(`Data inválida para ${field}.`);
  }
  return new Date(value.getTime());
}
