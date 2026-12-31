import { randomUUID } from "node:crypto";
import {
  RecurringFrequency,
  RecurringTransactionStatus,
  TransactionType,
} from "../enums/recurring-transaction.enums.js";
import type {
  CreateRecurringTransactionProps,
  RecurringTransactionProps,
  UpdateRecurringTransactionDetailsProps,
} from "../interfaces/recurring-transaction.interfaces.js";

export const MIN_RECURRING_NAME_LENGTH = 2;
export const MAX_RECURRING_NAME_LENGTH = 80;
export const MAX_RECURRING_DESCRIPTION_LENGTH = 500;
export const MIN_RECURRING_INTERVAL = 1;
export const MAX_RECURRING_INTERVAL = 365;
export const MAX_RECURRING_AMOUNT = 999_999_999_999.99;
const ISO_CIVIL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Valida se o texto representa uma data civil real no formato YYYY-MM-DD. */
export function validateRecurringCivilDate(value: string, fieldLabel = "data"): string {
  if (typeof value !== "string") {
    throw new TypeError(`A ${fieldLabel} deve ser um texto no formato YYYY-MM-DD.`);
  }
  const trimmed = value.trim();
  if (!ISO_CIVIL_DATE_PATTERN.test(trimmed)) {
    throw new TypeError(`A ${fieldLabel} deve estar no formato YYYY-MM-DD.`);
  }

  const [yearPart, monthPart, dayPart] = trimmed.split("-");
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    Number.isNaN(utcDate.getTime()) ||
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new RangeError(`A ${fieldLabel} informada não existe no calendário.`);
  }

  return trimmed;
}

export class RecurringTransaction {
  private readonly recurringId: string;
  private readonly recurringUserId: string;
  private recurringAccountId: string | null;
  private recurringDestinationAccountId: string | null;
  private recurringCategoryId: string | null;
  private recurringName: string;
  private recurringDescription: string | null;
  private recurringAmount: number;
  private recurringType: TransactionType;
  private recurringFrequency: RecurringFrequency;
  private recurringInterval: number;
  private recurringStartDate: string;
  private recurringEndDate: string | null;
  private recurringNextRunDate: string;
  private recurringStatus: RecurringTransactionStatus;
  private recurringInactivatedAt: Date | null;
  private recurringDeletedAt: Date | null;
  private readonly recurringCreatedAt: Date;
  private recurringUpdatedAt: Date;

  constructor(props: RecurringTransactionProps) {
    this.recurringId = validateRequiredText(props.id, "ID da recorrência");
    this.recurringUserId = validateRequiredText(props.userId, "ID do usuário");
    this.recurringAccountId = normalizeOptionalText(props.accountId, "ID da conta");
    this.recurringDestinationAccountId = normalizeOptionalText(
      props.destinationAccountId,
      "ID da conta de destino",
    );
    this.recurringCategoryId = normalizeOptionalText(props.categoryId, "ID da categoria");
    this.recurringName = validateRecurringName(props.name);
    this.recurringDescription = normalizeOptionalDescription(props.description);
    this.recurringAmount = validatePositiveCurrencyAmount(props.amount);
    this.recurringType = validateEnumValue(props.type, TransactionType, "tipo da recorrência");
    this.recurringFrequency = validateEnumValue(
      props.frequency,
      RecurringFrequency,
      "frequência da recorrência",
    );
    this.recurringInterval = validateInterval(props.interval);
    this.recurringStartDate = validateRecurringCivilDate(props.startDate, "data de início");
    this.recurringEndDate =
      props.endDate === null || props.endDate === undefined
        ? null
        : validateRecurringCivilDate(props.endDate, "data final");
    this.recurringNextRunDate = validateRecurringCivilDate(props.nextRunDate, "próxima ocorrência");
    this.recurringStatus = validateEnumValue(
      props.status,
      RecurringTransactionStatus,
      "status da recorrência",
    );
    this.recurringInactivatedAt =
      props.inactivatedAt === null
        ? null
        : copyValidDate(props.inactivatedAt, "inactivatedAt");
    this.recurringDeletedAt =
      props.deletedAt === null
        ? null
        : copyValidDate(props.deletedAt, "deletedAt");
    this.recurringCreatedAt = copyValidDate(props.createdAt, "createdAt");
    this.recurringUpdatedAt = copyValidDate(props.updatedAt, "updatedAt");

    assertDateOrderInvariants(
      this.recurringStartDate,
      this.recurringEndDate,
      this.recurringNextRunDate,
    );

    if (this.recurringUpdatedAt < this.recurringCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.ACTIVE && this.recurringInactivatedAt !== null) {
      throw new TypeError("Recorrência ativa não pode possuir inactivatedAt.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.ACTIVE && this.recurringAccountId === null) {
      throw new TypeError("Recorrência ativa deve possuir uma conta vinculada.");
    }
    if (this.recurringType === TransactionType.TRANSFER) {
      if (
        this.recurringStatus === RecurringTransactionStatus.ACTIVE &&
        this.recurringDestinationAccountId === null
      ) {
        throw new TypeError("Recorrência ativa de transferência deve possuir conta de destino.");
      }
      if (
        this.recurringDestinationAccountId !== null &&
        this.recurringAccountId !== null &&
        this.recurringDestinationAccountId === this.recurringAccountId
      ) {
        throw new TypeError("A conta de destino deve ser diferente da conta de origem.");
      }
    } else if (this.recurringDestinationAccountId !== null) {
      throw new TypeError(
        "A conta de destino só pode ser informada em recorrências de transferência.",
      );
    }
  }

  static create(props: CreateRecurringTransactionProps): RecurringTransaction {
    const now = copyValidDate(props.now ?? new Date(), "data de criação");
    const accountId = validateRequiredText(props.accountId, "ID da conta");
    const startDate = validateRecurringCivilDate(props.startDate, "data de início");

    return new RecurringTransaction({
      id: props.id ?? randomUUID(),
      userId: props.userId,
      accountId,
      destinationAccountId: props.destinationAccountId ?? null,
      categoryId: props.categoryId ?? null,
      name: props.name,
      description: props.description ?? null,
      amount: props.amount,
      type: props.type,
      frequency: props.frequency,
      interval: props.interval ?? 1,
      startDate,
      endDate: props.endDate ?? null,
      nextRunDate: startDate,
      status: RecurringTransactionStatus.ACTIVE,
      inactivatedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  get id(): string { return this.recurringId; }
  get userId(): string { return this.recurringUserId; }
  get accountId(): string | null { return this.recurringAccountId; }
  get destinationAccountId(): string | null { return this.recurringDestinationAccountId; }
  get categoryId(): string | null { return this.recurringCategoryId; }
  get name(): string { return this.recurringName; }
  get description(): string | null { return this.recurringDescription; }
  get amount(): number { return this.recurringAmount; }
  get type(): TransactionType { return this.recurringType; }
  get frequency(): RecurringFrequency { return this.recurringFrequency; }
  get interval(): number { return this.recurringInterval; }
  get startDate(): string { return this.recurringStartDate; }
  get endDate(): string | null { return this.recurringEndDate; }
  get nextRunDate(): string { return this.recurringNextRunDate; }
  get status(): RecurringTransactionStatus { return this.recurringStatus; }
  get inactivatedAt(): Date | null {
    return this.recurringInactivatedAt ? new Date(this.recurringInactivatedAt.getTime()) : null;
  }
  get deletedAt(): Date | null {
    return this.recurringDeletedAt ? new Date(this.recurringDeletedAt.getTime()) : null;
  }
  get createdAt(): Date { return new Date(this.recurringCreatedAt.getTime()); }
  get updatedAt(): Date { return new Date(this.recurringUpdatedAt.getTime()); }

  /** Atualiza os dados cadastrais e de agenda de uma recorrência não excluída. */
  updateDetails(
    props: UpdateRecurringTransactionDetailsProps,
    updatedAt: Date = new Date(),
  ): void {
    if (this.recurringDeletedAt !== null) {
      throw new TypeError("Uma recorrência excluída não pode ser alterada.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.CLOSED) {
      throw new TypeError("Uma recorrência encerrada não pode ser editada.");
    }
    const nextUpdatedAt = copyValidDate(updatedAt, "updatedAt");
    if (nextUpdatedAt < this.recurringCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }

    const nextAccountId =
      props.accountId !== undefined
        ? validateRequiredText(props.accountId, "ID da conta")
        : this.recurringAccountId;
    const nextCategoryId =
      props.categoryId !== undefined
        ? normalizeOptionalText(props.categoryId, "ID da categoria")
        : this.recurringCategoryId;
    const nextName =
      props.name !== undefined ? validateRecurringName(props.name) : this.recurringName;
    const nextDescription =
      props.description !== undefined
        ? normalizeOptionalDescription(props.description)
        : this.recurringDescription;
    const nextAmount =
      props.amount !== undefined
        ? validatePositiveCurrencyAmount(props.amount)
        : this.recurringAmount;
    const nextType =
      props.type !== undefined
        ? validateEnumValue(props.type, TransactionType, "tipo da recorrência")
        : this.recurringType;
    const nextFrequency =
      props.frequency !== undefined
        ? validateEnumValue(props.frequency, RecurringFrequency, "frequência da recorrência")
        : this.recurringFrequency;
    const nextInterval =
      props.interval !== undefined ? validateInterval(props.interval) : this.recurringInterval;

    const previousStartDate = this.recurringStartDate;
    const nextStartDate =
      props.startDate !== undefined
        ? validateRecurringCivilDate(props.startDate, "data de início")
        : this.recurringStartDate;
    const nextEndDate =
      props.endDate !== undefined
        ? props.endDate === null
          ? null
          : validateRecurringCivilDate(props.endDate, "data final")
        : this.recurringEndDate;

    let nextRunDate: string;
    if (props.nextRunDate !== undefined) {
      nextRunDate = validateRecurringCivilDate(props.nextRunDate, "próxima ocorrência");
    } else if (
      props.startDate !== undefined &&
      (this.recurringNextRunDate === previousStartDate || nextStartDate > this.recurringNextRunDate)
    ) {
      nextRunDate = nextStartDate;
    } else {
      nextRunDate = this.recurringNextRunDate;
    }

    assertDateOrderInvariants(nextStartDate, nextEndDate, nextRunDate);

    let nextDestinationAccountId: string | null;
    if (nextType !== TransactionType.TRANSFER) {
      if (props.destinationAccountId !== undefined && props.destinationAccountId !== null) {
        throw new TypeError(
          "A conta de destino só pode ser informada em recorrências de transferência.",
        );
      }
      nextDestinationAccountId = null;
    } else {
      nextDestinationAccountId =
        props.destinationAccountId !== undefined
          ? normalizeOptionalText(props.destinationAccountId, "ID da conta de destino")
          : this.recurringDestinationAccountId;

      if (
        this.recurringStatus === RecurringTransactionStatus.ACTIVE &&
        nextDestinationAccountId === null
      ) {
        throw new TypeError("A conta de destino é obrigatória para recorrências de transferência.");
      }
      if (
        nextDestinationAccountId !== null &&
        nextAccountId !== null &&
        nextDestinationAccountId === nextAccountId
      ) {
        throw new TypeError("A conta de destino deve ser diferente da conta de origem.");
      }
    }

    this.recurringAccountId = nextAccountId;
    this.recurringDestinationAccountId = nextDestinationAccountId;
    this.recurringCategoryId = nextCategoryId;
    this.recurringName = nextName;
    this.recurringDescription = nextDescription;
    this.recurringAmount = nextAmount;
    this.recurringType = nextType;
    this.recurringFrequency = nextFrequency;
    this.recurringInterval = nextInterval;
    this.recurringStartDate = nextStartDate;
    this.recurringEndDate = nextEndDate;
    this.recurringNextRunDate = nextRunDate;
    this.recurringUpdatedAt = nextUpdatedAt;
  }

  /** Desativa uma regra recorrente ativa preservando o histórico. */
  deactivate(inactivatedAt: Date = new Date()): void {
    const nextInactivatedAt = copyValidDate(inactivatedAt, "inactivatedAt");
    if (this.recurringDeletedAt !== null) {
      throw new TypeError("Uma recorrência excluída não pode ser desativada.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.CLOSED) {
      throw new TypeError("Uma recorrência encerrada não pode ser desativada.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.INACTIVE) {
      throw new TypeError("Esta recorrência já está inativa.");
    }
    if (nextInactivatedAt < this.recurringCreatedAt) {
      throw new RangeError("inactivatedAt não pode ser anterior a createdAt.");
    }

    this.recurringStatus = RecurringTransactionStatus.INACTIVE;
    this.recurringInactivatedAt = nextInactivatedAt;
    this.recurringUpdatedAt = nextInactivatedAt;
  }

  /** Reativa uma regra recorrente previamente desativada. */
  reactivate(reactivatedAt: Date = new Date()): void {
    const nextReactivatedAt = copyValidDate(reactivatedAt, "reactivatedAt");
    if (this.recurringDeletedAt !== null) {
      throw new TypeError("Uma recorrência excluída não pode ser reativada.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.CLOSED) {
      throw new TypeError("Uma recorrência encerrada não pode ser reativada.");
    }
    if (this.recurringStatus === RecurringTransactionStatus.ACTIVE) {
      throw new TypeError("Esta recorrência já está ativa.");
    }
    if (this.recurringAccountId === null) {
      throw new TypeError("Vincule uma conta ativa antes de reativar esta recorrência.");
    }
    if (
      this.recurringType === TransactionType.TRANSFER &&
      this.recurringDestinationAccountId === null
    ) {
      throw new TypeError(
        "Vincule uma conta de destino ativa antes de reativar esta transferência recorrente.",
      );
    }
    if (nextReactivatedAt < this.recurringCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }

    this.recurringStatus = RecurringTransactionStatus.ACTIVE;
    this.recurringInactivatedAt = null;
    this.recurringUpdatedAt = nextReactivatedAt;
  }

  /** Avança nextRunDate após processar uma ocorrência ou encerra a regra ao atingir endDate. */
  advanceAfterOccurrence(nextRunDate: string | null, updatedAt: Date = new Date()): void {
    const nextUpdatedAt = copyValidDate(updatedAt, "updatedAt");
    if (this.recurringDeletedAt !== null) {
      throw new TypeError("Uma recorrência excluída não pode ser avançada.");
    }
    if (this.recurringStatus !== RecurringTransactionStatus.ACTIVE) {
      throw new TypeError("Apenas recorrências ativas podem avançar ocorrências.");
    }
    if (nextUpdatedAt < this.recurringCreatedAt) {
      throw new RangeError("updatedAt não pode ser anterior a createdAt.");
    }

    if (nextRunDate === null) {
      this.recurringStatus = RecurringTransactionStatus.CLOSED;
      this.recurringUpdatedAt = nextUpdatedAt;
      return;
    }

    const validatedNextRunDate = validateRecurringCivilDate(nextRunDate, "próxima ocorrência");
    assertDateOrderInvariants(this.recurringStartDate, this.recurringEndDate, validatedNextRunDate);
    this.recurringNextRunDate = validatedNextRunDate;
    this.recurringUpdatedAt = nextUpdatedAt;
  }

  /** Realiza a exclusão lógica da recorrência preenchendo deletedAt. */
  softDelete(deletedAt: Date = new Date()): void {
    const nextDeletedAt = copyValidDate(deletedAt, "deletedAt");
    if (this.recurringDeletedAt !== null) {
      throw new TypeError("A recorrência já foi excluída.");
    }
    if (nextDeletedAt < this.recurringCreatedAt) {
      throw new RangeError("deletedAt não pode ser anterior a createdAt.");
    }

    this.recurringDeletedAt = nextDeletedAt;
    this.recurringUpdatedAt = nextDeletedAt;
  }

  toJSON(): RecurringTransactionProps {
    return {
      id: this.recurringId,
      userId: this.recurringUserId,
      accountId: this.recurringAccountId,
      destinationAccountId: this.recurringDestinationAccountId,
      categoryId: this.recurringCategoryId,
      name: this.recurringName,
      description: this.recurringDescription,
      amount: this.recurringAmount,
      type: this.recurringType,
      frequency: this.recurringFrequency,
      interval: this.recurringInterval,
      startDate: this.recurringStartDate,
      endDate: this.recurringEndDate,
      nextRunDate: this.recurringNextRunDate,
      status: this.recurringStatus,
      inactivatedAt: this.inactivatedAt,
      deletedAt: this.deletedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

function assertDateOrderInvariants(
  startDate: string,
  endDate: string | null,
  nextRunDate: string,
): void {
  if (endDate !== null && endDate < startDate) {
    throw new RangeError("A data final não pode ser anterior à data de início.");
  }
  if (nextRunDate < startDate) {
    throw new RangeError("A próxima ocorrência não pode ser anterior à data de início.");
  }
  if (endDate !== null && nextRunDate > endDate) {
    throw new RangeError("A próxima ocorrência não pode ser posterior à data final.");
  }
}

function validateRequiredText(value: string, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${field} é obrigatório.`);
  }
  return value.trim();
}

function normalizeOptionalText(value: string | null | undefined, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError(`${field} deve ser um texto.`);
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function validateRecurringName(value: string): string {
  if (typeof value !== "string") {
    throw new TypeError("O nome da recorrência deve ser um texto.");
  }
  const trimmed = value.trim();
  if (trimmed.length < MIN_RECURRING_NAME_LENGTH || trimmed.length > MAX_RECURRING_NAME_LENGTH) {
    throw new RangeError(
      `O nome da recorrência deve possuir entre ${MIN_RECURRING_NAME_LENGTH} e ${MAX_RECURRING_NAME_LENGTH} caracteres.`,
    );
  }
  return trimmed;
}

function normalizeOptionalDescription(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TypeError("A descrição da recorrência deve ser um texto.");
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > MAX_RECURRING_DESCRIPTION_LENGTH) {
    throw new RangeError(
      `A descrição da recorrência deve possuir no máximo ${MAX_RECURRING_DESCRIPTION_LENGTH} caracteres.`,
    );
  }
  return trimmed;
}

function validatePositiveCurrencyAmount(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError("O valor da recorrência deve ser um número válido.");
  }
  if (value <= 0) {
    throw new RangeError("O valor da recorrência deve ser maior que zero.");
  }
  if (value > MAX_RECURRING_AMOUNT) {
    throw new RangeError("O valor da recorrência excede o limite máximo permitido.");
  }
  if (Number(value.toFixed(2)) !== value) {
    throw new RangeError("O valor da recorrência deve possuir no máximo 2 casas decimais.");
  }
  return Number(value.toFixed(2));
}

function validateInterval(value: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new TypeError("O intervalo de repetição deve ser um número inteiro.");
  }
  if (value < MIN_RECURRING_INTERVAL || value > MAX_RECURRING_INTERVAL) {
    throw new RangeError(
      `O intervalo de repetição deve estar entre ${MIN_RECURRING_INTERVAL} e ${MAX_RECURRING_INTERVAL}.`,
    );
  }
  return value;
}

function validateEnumValue<T extends Record<string, string>>(
  value: unknown,
  enumObject: T,
  field: string,
): T[keyof T] {
  if (typeof value !== "string" || !Object.values(enumObject).includes(value)) {
    throw new TypeError(`Valor inválido para ${field}.`);
  }
  return value as T[keyof T];
}

function copyValidDate(value: Date, field: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TypeError(`Data inválida para ${field}.`);
  }
  return new Date(value.getTime());
}
