import { z } from "zod";
import {
  MAX_RECURRING_AMOUNT,
  MAX_RECURRING_DESCRIPTION_LENGTH,
  MAX_RECURRING_INTERVAL,
  MAX_RECURRING_NAME_LENGTH,
  MIN_RECURRING_INTERVAL,
  MIN_RECURRING_NAME_LENGTH,
  validateRecurringCivilDate,
} from "../../domain/entities/recurring-transaction.entity.js";
import {
  RecurringFrequency,
  RecurringTransactionSortBy,
  RecurringTransactionStatusFilter,
  SortOrder,
  TransactionType,
} from "../../domain/enums/recurring-transaction.enums.js";

const civilDateSchema = z
  .string({ error: "A data deve ser um texto no formato YYYY-MM-DD." })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "A data deve estar no formato YYYY-MM-DD.")
  .refine(
    (value) => {
      try {
        validateRecurringCivilDate(value);
        return true;
      } catch {
        return false;
      }
    },
    { message: "A data informada não existe no calendário." },
  );

const optionalNullableCivilDateSchema = z
  .union([civilDateSchema, z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const optionalCategoryIdSchema = z
  .union([z.string().trim().uuid("ID da categoria inválido."), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const optionalDestinationAccountIdSchema = z
  .union([z.string().trim().uuid("ID da conta de destino inválido."), z.literal(""), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const optionalDescriptionSchema = z
  .union([
    z
      .string({ error: "A descrição da recorrência deve ser um texto." })
      .trim()
      .max(
        MAX_RECURRING_DESCRIPTION_LENGTH,
        `A descrição da recorrência deve possuir no máximo ${MAX_RECURRING_DESCRIPTION_LENGTH} caracteres.`,
      ),
    z.literal(""),
    z.null(),
  ])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const recurringNameSchema = z
  .string({ error: "O nome da recorrência é obrigatório." })
  .trim()
  .min(
    MIN_RECURRING_NAME_LENGTH,
    `O nome da recorrência deve possuir pelo menos ${MIN_RECURRING_NAME_LENGTH} caracteres.`,
  )
  .max(
    MAX_RECURRING_NAME_LENGTH,
    `O nome da recorrência deve possuir no máximo ${MAX_RECURRING_NAME_LENGTH} caracteres.`,
  );

const recurringAmountSchema = z
  .number({ error: "O valor da recorrência deve ser numérico." })
  .finite("O valor da recorrência deve ser um número válido.")
  .positive("O valor da recorrência deve ser maior que zero.")
  .max(MAX_RECURRING_AMOUNT, "O valor da recorrência excede o limite máximo permitido.")
  .refine(
    (value) => Number.isFinite(value) && Number(value.toFixed(2)) === value,
    "O valor da recorrência deve possuir no máximo 2 casas decimais.",
  );

const recurringIntervalSchema = z
  .number({ error: "O intervalo de repetição deve ser numérico." })
  .int("O intervalo de repetição deve ser um número inteiro.")
  .min(
    MIN_RECURRING_INTERVAL,
    `O intervalo de repetição deve ser no mínimo ${MIN_RECURRING_INTERVAL}.`,
  )
  .max(
    MAX_RECURRING_INTERVAL,
    `O intervalo de repetição deve ser no máximo ${MAX_RECURRING_INTERVAL}.`,
  );

const transactionTypeSchema = z.enum(
  [TransactionType.INCOME, TransactionType.EXPENSE, TransactionType.TRANSFER] as const,
  { error: "Tipo da recorrência inválido." },
);

const recurringFrequencySchema = z.enum(
  [
    RecurringFrequency.DAILY,
    RecurringFrequency.WEEKLY,
    RecurringFrequency.MONTHLY,
    RecurringFrequency.YEARLY,
  ] as const,
  { error: "Frequência da recorrência inválida." },
);

export const recurringIdParamSchema = z.object({
  recurringId: z.string().trim().uuid("ID da recorrência inválido."),
});

export const createRecurringTransactionSchema = z
  .object({
    accountId: z.string().trim().uuid("ID da conta inválido."),
    destinationAccountId: optionalDestinationAccountIdSchema,
    categoryId: optionalCategoryIdSchema,
    name: recurringNameSchema,
    description: optionalDescriptionSchema,
    amount: recurringAmountSchema,
    type: transactionTypeSchema,
    frequency: recurringFrequencySchema,
    interval: recurringIntervalSchema.optional(),
    startDate: civilDateSchema,
    endDate: optionalNullableCivilDateSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "A data final não pode ser anterior à data de início.",
      });
    }

    if (data.type === TransactionType.TRANSFER) {
      if (!data.destinationAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "A conta de destino é obrigatória para transferências recorrentes.",
        });
        return;
      }
      if (data.destinationAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "A conta de destino deve ser diferente da conta de origem.",
        });
      }
      return;
    }

    if (data.destinationAccountId !== undefined && data.destinationAccountId !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "A conta de destino só pode ser informada em transferências recorrentes.",
      });
    }
  });

export const updateRecurringTransactionSchema = z
  .object({
    accountId: z.string().trim().uuid("ID da conta inválido.").optional(),
    destinationAccountId: optionalDestinationAccountIdSchema,
    categoryId: optionalCategoryIdSchema,
    name: recurringNameSchema.optional(),
    description: optionalDescriptionSchema,
    amount: recurringAmountSchema.optional(),
    type: transactionTypeSchema.optional(),
    frequency: recurringFrequencySchema.optional(),
    interval: recurringIntervalSchema.optional(),
    startDate: civilDateSchema.optional(),
    endDate: optionalNullableCivilDateSchema,
    nextRunDate: civilDateSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.accountId !== undefined ||
      data.destinationAccountId !== undefined ||
      data.categoryId !== undefined ||
      data.name !== undefined ||
      data.description !== undefined ||
      data.amount !== undefined ||
      data.type !== undefined ||
      data.frequency !== undefined ||
      data.interval !== undefined ||
      data.startDate !== undefined ||
      data.endDate !== undefined ||
      data.nextRunDate !== undefined,
    { message: "Informe ao menos um campo para atualizar a recorrência." },
  )
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "A data final não pode ser anterior à data de início.",
      });
    }
    if (data.startDate && data.nextRunDate && data.nextRunDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nextRunDate"],
        message: "A próxima ocorrência não pode ser anterior à data de início.",
      });
    }
    if (data.endDate && data.nextRunDate && data.nextRunDate > data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nextRunDate"],
        message: "A próxima ocorrência não pode ser posterior à data final.",
      });
    }
    if (data.type === TransactionType.TRANSFER && data.destinationAccountId === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "A conta de destino é obrigatória para transferências recorrentes.",
      });
    }
    if (
      data.type !== undefined &&
      data.type !== TransactionType.TRANSFER &&
      data.destinationAccountId !== undefined &&
      data.destinationAccountId !== null
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "A conta de destino só pode ser informada em transferências recorrentes.",
      });
    }
    if (
      data.accountId !== undefined &&
      data.destinationAccountId !== undefined &&
      data.destinationAccountId !== null &&
      data.accountId === data.destinationAccountId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destinationAccountId"],
        message: "A conta de destino deve ser diferente da conta de origem.",
      });
    }
  });

export const listRecurringTransactionsQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    status: z
      .enum(
        [
          RecurringTransactionStatusFilter.ACTIVE,
          RecurringTransactionStatusFilter.INACTIVE,
          RecurringTransactionStatusFilter.CLOSED,
          RecurringTransactionStatusFilter.ALL,
        ] as const,
        { error: "Status da recorrência inválido." },
      )
      .optional(),
    type: transactionTypeSchema.optional(),
    accountId: z.string().trim().uuid("ID da conta inválido.").optional(),
    categoryId: z.string().trim().uuid("ID da categoria inválido.").optional(),
    frequency: recurringFrequencySchema.optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(80, "O termo de busca deve possuir no máximo 80 caracteres.")
      .optional(),
    sortBy: z
      .enum(
        [
          RecurringTransactionSortBy.NEXT_RUN_DATE,
          RecurringTransactionSortBy.AMOUNT,
          RecurringTransactionSortBy.NAME,
          RecurringTransactionSortBy.CREATED_AT,
        ] as const,
        { error: "Campo de ordenação inválido." },
      )
      .optional(),
    sortOrder: z
      .enum([SortOrder.ASC, SortOrder.DESC] as const, {
        error: "Ordem de classificação inválida.",
      })
      .optional(),
  })
  .strict();
