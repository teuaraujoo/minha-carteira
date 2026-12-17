import { z } from "zod";
import {
  DASHBOARD_MAX_MONTH,
  DASHBOARD_MAX_MONTHS_WINDOW,
  DASHBOARD_MAX_YEAR,
  DASHBOARD_MIN_MONTH,
  DASHBOARD_MIN_MONTHS_WINDOW,
  DASHBOARD_MIN_YEAR,
} from "../../domain/services/dashboard-metrics.calculator.js";

const COMPETENCE_REGEX = /^(\d{4})-(\d{2})$/;

const competenceQuerySchema = z
  .string({ error: "A competência deve ser um texto no formato YYYY-MM." })
  .trim()
  .regex(COMPETENCE_REGEX, "A competência deve seguir o formato YYYY-MM.")
  .refine((value) => {
    const match = COMPETENCE_REGEX.exec(value);
    if (!match) return false;
    const year = Number.parseInt(match[1]!, 10);
    const month = Number.parseInt(match[2]!, 10);
    return (
      year >= DASHBOARD_MIN_YEAR &&
      year <= DASHBOARD_MAX_YEAR &&
      month >= DASHBOARD_MIN_MONTH &&
      month <= DASHBOARD_MAX_MONTH
    );
  }, `A competência deve estar entre ${DASHBOARD_MIN_YEAR}-01 e ${DASHBOARD_MAX_YEAR}-12.`);

const monthsQuerySchema = z
  .string({ error: "A janela de meses deve ser um número inteiro." })
  .trim()
  .regex(/^\d+$/, "A janela de meses deve ser um número inteiro.")
  .transform((value) => Number.parseInt(value, 10))
  .refine(
    (value) =>
      value >= DASHBOARD_MIN_MONTHS_WINDOW && value <= DASHBOARD_MAX_MONTHS_WINDOW,
    `A janela de meses deve estar entre ${DASHBOARD_MIN_MONTHS_WINDOW} e ${DASHBOARD_MAX_MONTHS_WINDOW}.`,
  );

export const dashboardQuerySchema = z
  .object({
    competence: competenceQuerySchema.optional(),
    months: monthsQuerySchema.optional(),
  })
  .strict();
