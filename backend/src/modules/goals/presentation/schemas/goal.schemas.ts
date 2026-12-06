import { z } from "zod";
import { GoalStatus } from "../../domain/enums/goal.enums.js";

const moneyAmountSchema = z
  .number({ message: "Informe um valor numérico válido." })
  .positive("O valor deve ser maior que zero.")
  .refine(
    (val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-6,
    "O valor pode ter no máximo 2 casas decimais.",
  );

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Informe uma cor hexadecimal válida (#RRGGBB).");

export const goalIdParamSchema = z.object({
  goalId: z.string().uuid("O identificador da meta deve ser um UUID válido."),
});

export const listGoalsQuerySchema = z.object({
  status: z.nativeEnum(GoalStatus).optional(),
});

export const createGoalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome da meta deve ter pelo menos 2 caracteres.")
    .max(80, "O nome da meta deve ter no máximo 80 caracteres."),
  description: z.string().trim().max(255).nullable().optional(),
  color: hexColorSchema.nullable().optional(),
  icon: z.string().trim().min(1).max(40).nullable().optional(),
  targetAmount: moneyAmountSchema.nullable().optional(),
  targetDate: z.coerce.date().nullable().optional(),
});

export const updateGoalSchema = z.object({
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
  targetDate: z.coerce.date().nullable().optional(),
  status: z.nativeEnum(GoalStatus).optional(),
});

export const createGoalContributionSchema = z.object({
  accountId: z.string().uuid("Selecione uma conta financeira válida."),
  amount: moneyAmountSchema,
  description: z.string().trim().max(160).nullable().optional(),
  contributedAt: z.coerce.date().optional(),
});
