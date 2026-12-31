import { z } from "zod";
import {
  MAX_BUDGET_LIMIT_AMOUNT,
  MAX_BUDGET_MONTH,
  MAX_BUDGET_NOTES_LENGTH,
  MAX_BUDGET_YEAR,
  MIN_BUDGET_MONTH,
  MIN_BUDGET_YEAR,
} from "../../domain/entities/budget.entity.js";
import {
  BudgetAlertStatusFilter,
  BudgetSortBy,
  SortOrder,
} from "../../domain/enums/budget.enums.js";

const budgetYearSchema = z
  .number({ error: "O ano da competência deve ser numérico." })
  .int("O ano da competência deve ser um número inteiro.")
  .min(MIN_BUDGET_YEAR, `O ano da competência deve ser no mínimo ${MIN_BUDGET_YEAR}.`)
  .max(MAX_BUDGET_YEAR, `O ano da competência deve ser no máximo ${MAX_BUDGET_YEAR}.`);

const budgetMonthSchema = z
  .number({ error: "O mês da competência deve ser numérico." })
  .int("O mês da competência deve ser um número inteiro.")
  .min(MIN_BUDGET_MONTH, `O mês da competência deve ser no mínimo ${MIN_BUDGET_MONTH}.`)
  .max(MAX_BUDGET_MONTH, `O mês da competência deve ser no máximo ${MAX_BUDGET_MONTH}.`);

const budgetLimitAmountSchema = z
  .number({ error: "O limite do orçamento deve ser numérico." })
  .finite("O limite do orçamento deve ser um número válido.")
  .positive("O limite do orçamento deve ser maior que zero.")
  .max(MAX_BUDGET_LIMIT_AMOUNT, "O limite do orçamento excede o limite máximo permitido.")
  .refine(
    (value) => Number.isFinite(value) && Number(value.toFixed(2)) === value,
    "O limite do orçamento deve possuir no máximo 2 casas decimais.",
  );

const optionalNotesSchema = z
  .union([
    z
      .string({ error: "A observação do orçamento deve ser um texto." })
      .trim()
      .max(
        MAX_BUDGET_NOTES_LENGTH,
        `A observação do orçamento deve possuir no máximo ${MAX_BUDGET_NOTES_LENGTH} caracteres.`,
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

const queryIntegerSchema = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} inválido.` })
    .trim()
    .regex(/^\d+$/, `${label} deve ser um número inteiro.`)
    .transform((value) => Number.parseInt(value, 10))
    .refine((value) => value >= min && value <= max, {
      message: `${label} deve estar entre ${min} e ${max}.`,
    });

export const budgetIdParamSchema = z.object({
  budgetId: z.string().trim().uuid("ID do orçamento inválido."),
});

const optionalAutoRenewSchema = z
  .boolean({ error: "A opção de repetição mensal deve ser booleana." })
  .optional();

export const createBudgetSchema = z
  .object({
    categoryId: z.string().trim().uuid("ID da categoria inválido."),
    year: budgetYearSchema,
    month: budgetMonthSchema,
    limitAmount: budgetLimitAmountSchema,
    notes: optionalNotesSchema,
    autoRenew: optionalAutoRenewSchema,
  })
  .strict();

export const copyPreviousMonthBudgetsSchema = z
  .object({
    year: budgetYearSchema,
    month: budgetMonthSchema,
  })
  .strict();

export const updateBudgetSchema = z
  .object({
    limitAmount: budgetLimitAmountSchema.optional(),
    notes: optionalNotesSchema,
    autoRenew: optionalAutoRenewSchema,
  })
  .strict()
  .refine(
    (data) =>
      data.limitAmount !== undefined ||
      data.notes !== undefined ||
      data.autoRenew !== undefined,
    {
      message: "Informe ao menos um campo para atualizar o orçamento.",
    },
  );

export const listBudgetsQuerySchema = z
  .object({
    page: z.string().optional(),
    pageSize: z.string().optional(),
    year: queryIntegerSchema(MIN_BUDGET_YEAR, MAX_BUDGET_YEAR, "Ano da competência").optional(),
    month: queryIntegerSchema(MIN_BUDGET_MONTH, MAX_BUDGET_MONTH, "Mês da competência").optional(),
    alertStatus: z
      .enum(
        [
          BudgetAlertStatusFilter.ON_TRACK,
          BudgetAlertStatusFilter.WARNING,
          BudgetAlertStatusFilter.EXCEEDED,
          BudgetAlertStatusFilter.ALL,
        ] as const,
        { error: "Status de alerta do orçamento inválido." },
      )
      .optional(),
    search: z
      .string({ error: "O termo de busca deve ser um texto." })
      .trim()
      .max(80, "O termo de busca deve possuir no máximo 80 caracteres.")
      .optional(),
    sortBy: z
      .enum(
        [
          BudgetSortBy.USAGE_PERCENTAGE,
          BudgetSortBy.LIMIT_AMOUNT,
          BudgetSortBy.SPENT_AMOUNT,
          BudgetSortBy.CATEGORY_NAME,
          BudgetSortBy.CREATED_AT,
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
