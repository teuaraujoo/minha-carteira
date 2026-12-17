import { z } from "zod";

const MIN_CIVIL_DATE_YEAR = 1900;
const MAX_CIVIL_DATE_YEAR = 2100;
const CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

function isValidCivilCalendarDate(
  year: number,
  month: number,
  day: number,
  minYear: number,
  maxYear: number,
): boolean {
  if (year < minYear || year > maxYear) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

/** Faz o parsing estrito de string YYYY-MM-DD ou ISO-8601 dentro da faixa de anos permitida. */
export function parseStrictCivilOrIsoDate(
  value: string,
  minYear = MIN_CIVIL_DATE_YEAR,
  maxYear = MAX_CIVIL_DATE_YEAR,
): Date | null {
  const trimmed = value.trim();
  const civilMatch = CIVIL_DATE_PATTERN.exec(trimmed);
  if (civilMatch) {
    const year = Number.parseInt(civilMatch[1]!, 10);
    const month = Number.parseInt(civilMatch[2]!, 10);
    const day = Number.parseInt(civilMatch[3]!, 10);
    if (!isValidCivilCalendarDate(year, month, day, minYear, maxYear)) {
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

  if (!isValidCivilCalendarDate(year, month, day, minYear, maxYear)) {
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

/** Cria schema Zod para validação estrita de datas civis ou ISO-8601 (sem coerção de números/booleanos). */
export function createStrictCivilOrIsoDateSchema(
  minYear = MIN_CIVIL_DATE_YEAR,
  maxYear = MAX_CIVIL_DATE_YEAR,
) {
  return z
    .string({ error: "Informe uma data válida no formato YYYY-MM-DD ou ISO-8601." })
    .refine(
      (value) => parseStrictCivilOrIsoDate(value, minYear, maxYear) !== null,
      `Informe uma data válida no formato YYYY-MM-DD ou ISO-8601 entre ${minYear} e ${maxYear}.`,
    )
    .transform((value) => parseStrictCivilOrIsoDate(value, minYear, maxYear)!);
}
