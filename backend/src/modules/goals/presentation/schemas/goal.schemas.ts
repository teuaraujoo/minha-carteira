import { z } from "zod";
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

const MIN_GOAL_DATE_YEAR = 1900;
const MAX_GOAL_DATE_YEAR = 2100;
const CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

function isValidCivilCalendarDate(year: number, month: number, day: number): boolean {
  if (year < MIN_GOAL_DATE_YEAR || year > MAX_GOAL_DATE_YEAR) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function parseStrictDateInput(value: string): Date | null {
  const trimmed = value.trim();
  const civilMatch = CIVIL_DATE_PATTERN.exec(trimmed);
  if (civilMatch) {
    const year = Number.parseInt(civilMatch[1]!, 10);
    const month = Number.parseInt(civilMatch[2]!, 10);
    const day = Number.parseInt(civilMatch[3]!, 10);
    if (!isValidCivilCalendarDate(year, month, day)) {
      return null;
    }
    return new Date(Date.UTC(year, month - 1, day));
  }

  const isoMatch = ISO_DATETIME_PATTERN.exec(trimmed);
  if (!isoMatch) {
    return null;
  }

  const year = Number.parseInt(isoMatch[1]!, 10);
  const month = Number.parseInt(isoMatch[2]!, 10);
  const day = Number.parseInt(isoMatch[3]!, 10);
  const hour = Number.parseInt(isoMatch[4]!, 10);
  const minute = Number.parseInt(isoMatch[5]!, 10);
  const second = Number.parseInt(isoMatch[6]!, 10);
  const timezone = isoMatch[7]!;

  if (!isValidCivilCalendarDate(year, month, day)) {
    return null;
  }
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  if (timezone !== "Z") {
    const tzHours = Number.parseInt(timezone.slice(1, 3), 10);
    const tzMinutes = Number.parseInt(timezone.slice(4, 6), 10);
    if (tzHours > 23 || tzMinutes > 59) {
      return null;
    }
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const strictDateSchema = z
  .string({ error: "Informe uma data válida no formato YYYY-MM-DD ou ISO-8601." })
  .refine(
    (value) => parseStrictDateInput(value) !== null,
    `Informe uma data válida no formato YYYY-MM-DD ou ISO-8601 entre ${MIN_GOAL_DATE_YEAR} e ${MAX_GOAL_DATE_YEAR}.`,
  )
  .transform((value) => parseStrictDateInput(value)!);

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
    status: z.nativeEnum(GoalStatus).optional(),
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
