import { RecurringTransaction } from "../../domain/entities/recurring-transaction.entity.js";
import type {
  RecurringFrequency,
  RecurringTransactionStatus,
  TransactionType,
} from "../../domain/enums/recurring-transaction.enums.js";
import type { RecurringTransactionResponseDto } from "../dto/recurring-transaction.dto.js";

export interface RecurringTransactionRecord {
  id: string;
  userId: string;
  accountId: string | null;
  destinationAccountId?: string | null | undefined;
  categoryId: string | null;
  name: string;
  description: string | null;
  amount: unknown;
  type: string;
  frequency: string;
  interval: number;
  startDate: Date | string;
  endDate: Date | string | null;
  nextRunDate: Date | string;
  status: string;
  inactivatedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Converte registros Prisma para a entidade RecurringTransaction e desta para DTO HTTP. */
export class RecurringTransactionMapper {
  static toEntity(record: RecurringTransactionRecord): RecurringTransaction {
    return new RecurringTransaction({
      id: record.id,
      userId: record.userId,
      accountId: record.accountId,
      destinationAccountId: record.destinationAccountId ?? null,
      categoryId: record.categoryId,
      name: record.name,
      description: record.description,
      amount: decimalToPositiveNumber(record.amount),
      type: record.type as TransactionType,
      frequency: record.frequency as RecurringFrequency,
      interval: record.interval,
      startDate: toCivilDateString(record.startDate),
      endDate: record.endDate === null ? null : toCivilDateString(record.endDate),
      nextRunDate: toCivilDateString(record.nextRunDate),
      status: record.status as RecurringTransactionStatus,
      inactivatedAt: record.inactivatedAt,
      deletedAt: record.deletedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static toDto(
    recurringTransaction: RecurringTransaction,
    pendingOccurrenceDate: string | null = null,
  ): RecurringTransactionResponseDto {
    return {
      id: recurringTransaction.id,
      accountId: recurringTransaction.accountId,
      destinationAccountId: recurringTransaction.destinationAccountId,
      categoryId: recurringTransaction.categoryId,
      name: recurringTransaction.name,
      description: recurringTransaction.description,
      amount: recurringTransaction.amount,
      type: recurringTransaction.type,
      frequency: recurringTransaction.frequency,
      interval: recurringTransaction.interval,
      startDate: recurringTransaction.startDate,
      endDate: recurringTransaction.endDate,
      nextRunDate: recurringTransaction.nextRunDate,
      pendingOccurrenceDate,
      status: recurringTransaction.status,
      inactivatedAt: recurringTransaction.inactivatedAt
        ? recurringTransaction.inactivatedAt.toISOString()
        : null,
      createdAt: recurringTransaction.createdAt.toISOString(),
      updatedAt: recurringTransaction.updatedAt.toISOString(),
    };
  }
}

export const toRecurringTransactionResponseDto = RecurringTransactionMapper.toDto;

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

function toCivilDateString(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new TypeError("Data inválida retornada pelo banco de dados.");
    }
    return value.toISOString().slice(0, 10);
  }
  return value.trim().slice(0, 10);
}
