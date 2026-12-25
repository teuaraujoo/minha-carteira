import { RecurringFrequency } from "../enums/recurring-transaction.enums.js";
import { validateRecurringCivilDate } from "../entities/recurring-transaction.entity.js";

export const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

const saoPauloDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SAO_PAULO_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Retorna a data civil corrente (YYYY-MM-DD) no fuso horário America/Sao_Paulo. */
export function getSaoPauloCivilDateKey(now: Date = new Date()): string {
  const parts = saoPauloDateFormatter.formatToParts(now);
  const map = new Map(parts.map((part) => [part.type, part.value]));
  const year = map.get("year") ?? "1970";
  const month = map.get("month") ?? "01";
  const day = map.get("day") ?? "01";
  return `${year}-${month}-${day}`;
}

/** Converte um Date (DATE do PostgreSQL em UTC 00:00:00) para chave civil YYYY-MM-DD. */
export function formatUtcCivilDateKey(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Converte uma chave civil YYYY-MM-DD para Date em UTC 00:00:00.000Z. */
export function civilDateKeyToUtcDate(civilDate: string): Date {
  const validated = validateRecurringCivilDate(civilDate);
  return new Date(`${validated}T00:00:00.000Z`);
}

/** Calcula a quantidade de dias de um mês específico no calendário gregoriano. */
export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Calcula a próxima data civil de ocorrência preservando a âncora civil de `startDate`
 * (ex.: dia 31 em meses curtos ajusta para o último dia e retorna ao dia 31 nos meses seguintes;
 * 29/02 ajusta para 28/02 em anos não bissextos e volta para 29/02 nos bissextos).
 */
export function computeNextOccurrenceDate(params: {
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  currentOccurrenceDate: string;
}): string {
  if (!Number.isInteger(params.interval) || params.interval < 1) {
    throw new RangeError("O intervalo de repetição deve ser um inteiro positivo.");
  }

  const startValidated = validateRecurringCivilDate(params.startDate, "data de início");
  const currentValidated = validateRecurringCivilDate(
    params.currentOccurrenceDate,
    "ocorrência atual",
  );

  const [startYear, startMonth, startDay] = parseCivilDateParts(startValidated);
  const [currentYear, currentMonth, currentDay] = parseCivilDateParts(currentValidated);

  switch (params.frequency) {
    case RecurringFrequency.DAILY: {
      const next = new Date(Date.UTC(currentYear, currentMonth - 1, currentDay + params.interval));
      return formatUtcCivilDateKey(next);
    }
    case RecurringFrequency.WEEKLY: {
      const next = new Date(
        Date.UTC(currentYear, currentMonth - 1, currentDay + params.interval * 7),
      );
      return formatUtcCivilDateKey(next);
    }
    case RecurringFrequency.MONTHLY: {
      const totalMonths = currentYear * 12 + (currentMonth - 1) + params.interval;
      const targetYear = Math.floor(totalMonths / 12);
      const targetMonth = (totalMonths % 12) + 1;
      const clampedDay = Math.min(startDay, getDaysInMonth(targetYear, targetMonth));
      return formatCivilDateParts(targetYear, targetMonth, clampedDay);
    }
    case RecurringFrequency.YEARLY: {
      const targetYear = currentYear + params.interval;
      const targetMonth = startMonth;
      const clampedDay = Math.min(startDay, getDaysInMonth(targetYear, targetMonth));
      // Mantém compatibilidade mesmo se startYear for usado apenas como referência histórica.
      void startYear;
      return formatCivilDateParts(targetYear, targetMonth, clampedDay);
    }
  }
}

function parseCivilDateParts(civilDate: string): [number, number, number] {
  const [yearPart, monthPart, dayPart] = civilDate.split("-");
  return [Number(yearPart), Number(monthPart), Number(dayPart)];
}

function formatCivilDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
