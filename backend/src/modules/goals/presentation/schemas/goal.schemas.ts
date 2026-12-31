import { z } from "zod";
import { createStrictCivilOrIsoDateSchema } from "../../../../shared/presentation/http/strict-date-schema.js";
import { GoalContributionMode, GoalStatus } from "../../domain/enums/goal.enums.js";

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

export const contributionIdParamSchema = z.object({
  goalId: z.string().uuid("O identificador da meta deve ser um UUID válido."),
  contributionId: z.string().uuid("O identificador da contribuição deve ser um UUID válido."),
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

const optionalNullableUuidSchema = (invalidMessage: string) =>
  z
    .union([z.string().trim().uuid(invalidMessage), z.literal(""), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (value === null || value === "") return null;
      return value;
    });

export const createGoalContributionSchema = z
  .object({
    mode: z
      .enum(
        [
          GoalContributionMode.EXPENSE,
          GoalContributionMode.TRANSFER,
          GoalContributionMode.RECORD_ONLY,
        ] as const,
        { error: "Modo de contribuição inválido." },
      )
      .optional()
      .default(GoalContributionMode.EXPENSE),
    accountId: optionalNullableUuidSchema("Selecione uma conta financeira válida."),
    destinationAccountId: optionalNullableUuidSchema("Selecione uma conta de destino válida."),
    categoryId: optionalNullableUuidSchema("ID da categoria inválido."),
    amount: moneyAmountSchema,
    description: z.string().trim().max(160).nullable().optional(),
    contributedAt: strictDateSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const mode = data.mode ?? GoalContributionMode.EXPENSE;

    if (mode === GoalContributionMode.EXPENSE) {
      if (!data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accountId"],
          message: "Selecione uma conta de origem para este aporte.",
        });
      }
      if (data.destinationAccountId !== undefined && data.destinationAccountId !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "A conta de destino só é permitida no modo TRANSFER.",
        });
      }
      return;
    }

    if (mode === GoalContributionMode.TRANSFER) {
      if (!data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accountId"],
          message: "Selecione a conta de origem da transferência.",
        });
      }
      if (!data.destinationAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinationAccountId"],
          message: "Selecione a conta de destino da transferência.",
        });
      } else if (data.accountId && data.destinationAccountId === data.accountId) {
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
        message: "A conta de destino não é permitida no modo somente registro.",
      });
    }
  });
