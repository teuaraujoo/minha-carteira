import { z } from "zod";
import { createStrictCivilOrIsoDateSchema } from "../../../../shared/presentation/http/strict-date-schema.js";
import { GoalStatus } from "../../domain/enums/goal.enums.js";

const MAX_DECIMAL_14_2 = 999_999_999_999.99;

const moneyAmountSchema = z
  .number({ message: "Informe um valor numérico válido." })
  .finite("Informe um valor numérico finito.")
  .positive("O valor deve ser maior que zero.")
  .max(MAX_DECIMAL_14_2, "O valor excede o limite máximo permitido.")
  .refine(
    (val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6,
    "O valor pode ter no máximo 2 casas decimais.",
  );

const strictDateSchema = createStrictCivilOrIsoDateSchema();

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Informe uma cor hexadecimal válida (#RRGGBB).");

export const goalIdParamSchema = z.object({
  goalId: z.string().uuid("O identificador da meta deve ser um UUID válido."),
});

export const listGoalsQuerySchema = z
  .object({
    status: z.nativeEnum(GoalStatus).optional(),
  })
  .strict();

export const createGoalSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "O nome da meta deve ter pelo menos 2 caracteres.")
      .max(80, "O nome da meta deve ter no máximo 80 caracteres."),
    description: z.string().trim().max(255).nullable().optional(),
    color: hexColorSchema.nullable().optional(),
    icon: z.string().trim().min(1).max(40).nullable().optional(),
    targetAmount: moneyAmountSchema.nullable().optional(),
    targetDate: strictDateSchema.nullable().optional(),
  })
  .strict();

export const updateGoalSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "O nome da meta deve ter pelo menos 2 caracteres.")
      .max(80, "O nome da meta deve ter no máximo 80 caracteres.")
      .optional(),
    description: z.string().trim().max(255).nullable().optional(),
    color: hexColorSchema.nullable().optional(),
    icon: z.string().trim().min(1).max(40).nullable().optional(),
    targetAmount: moneyAmountSchema.nullable().optional(),
    targetDate: strictDateSchema.nullable().optional(),
    status: z.enum([GoalStatus.ACTIVE, GoalStatus.PAUSED, GoalStatus.COMPLETED] as const).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "Informe ao menos um campo para atualização.");

export const createGoalContributionSchema = z
  .object({
    accountId: z.string().uuid("Selecione uma conta financeira válida."),
    amount: moneyAmountSchema,
    description: z.string().trim().max(160).nullable().optional(),
    contributedAt: strictDateSchema.optional(),
  })
  .strict();
