import { format, isValid, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

import type {
  RecurringFrequency,
  RecurringTransactionStatus,
} from "@/services/recurring-transactions.service";

export const RECURRENCE_PRESETS = [
  { key: "WEEKLY_1", label: "Semanal", frequency: "WEEKLY", interval: 1 },
  { key: "WEEKLY_2", label: "Quinzenal", frequency: "WEEKLY", interval: 2 },
  { key: "MONTHLY_1", label: "Mensal", frequency: "MONTHLY", interval: 1 },
  { key: "MONTHLY_2", label: "Bimestral", frequency: "MONTHLY", interval: 2 },
  { key: "MONTHLY_3", label: "Trimestral", frequency: "MONTHLY", interval: 3 },
  { key: "MONTHLY_6", label: "Semestral", frequency: "MONTHLY", interval: 6 },
  { key: "YEARLY_1", label: "Anual", frequency: "YEARLY", interval: 1 },
] as const;

export type RecurrencePresetDefinition = (typeof RECURRENCE_PRESETS)[number];
export type RecurrencePresetKey = RecurrencePresetDefinition["key"] | "CUSTOM";

export interface FrequencyUnitOption {
  value: RecurringFrequency;
  singular: string;
  plural: string;
}

export const FREQUENCY_UNIT_OPTIONS: readonly FrequencyUnitOption[] = [
  { value: "DAILY", singular: "dia", plural: "dias" },
  { value: "WEEKLY", singular: "semana", plural: "semanas" },
  { value: "MONTHLY", singular: "mês", plural: "meses" },
  { value: "YEARLY", singular: "ano", plural: "anos" },
] as const;

export const FREQUENCY_UNIT_LABELS: Record<RecurringFrequency, string> = {
  DAILY: "dias",
  WEEKLY: "semanas",
  MONTHLY: "meses",
  YEARLY: "anos",
};

const FREQUENCY_UNIT_BY_VALUE = new Map<RecurringFrequency, FrequencyUnitOption>(
  FREQUENCY_UNIT_OPTIONS.map((item) => [item.value, item]),
);

export const RECURRING_STATUS_META: Record<
  RecurringTransactionStatus,
  { label: string; badgeVariant: "success" | "warning" | "muted" }
> = {
  ACTIVE: {
    label: "Ativa",
    badgeVariant: "success",
  },
  INACTIVE: {
    label: "Inativa",
    badgeVariant: "warning",
  },
  CLOSED: {
    label: "Encerrada",
    badgeVariant: "muted",
  },
};

/**
 * Identifica a chave de preset correspondente ao par (frequency, interval),
 * retornando "CUSTOM" quando não houver correspondência exata.
 */
export function resolvePresetKey(
  frequency: RecurringFrequency,
  interval: number,
): RecurrencePresetKey {
  const matched = RECURRENCE_PRESETS.find(
    (preset) =>
      preset.frequency === frequency && preset.interval === interval,
  );
  return matched ? matched.key : "CUSTOM";
}

/**
 * Formata a periodicidade da regra recorrente em texto legível em português.
 */
export function formatRecurrenceCadence(
  frequency: RecurringFrequency,
  interval: number,
): string {
  const normalizedInterval = Number.isFinite(interval) && interval >= 1 ? Math.trunc(interval) : 1;
  const preset = RECURRENCE_PRESETS.find(
    (item) =>
      item.frequency === frequency && item.interval === normalizedInterval,
  );
  if (preset) {
    return preset.label;
  }

  if (frequency === "DAILY" && normalizedInterval === 1) {
    return "Diária";
  }

  const unit = FREQUENCY_UNIT_BY_VALUE.get(frequency);
  if (!unit) {
    return `A cada ${normalizedInterval}`;
  }

  const unitLabel = normalizedInterval === 1 ? unit.singular : unit.plural;
  return `A cada ${normalizedInterval} ${unitLabel}`;
}

/**
 * Formata uma data civil ISO (YYYY-MM-DD) para exibição padrão brasileira (DD/MM/YYYY).
 */
export function formatCivilDate(dateString: string): string {
  const parsed = parseISO(dateString);
  if (!isValid(parsed)) return dateString;
  return format(parsed, "dd/MM/yyyy", { locale: ptBR });
}

const ISO_CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Verifica se o texto representa uma data civil real no formato YYYY-MM-DD.
 */
export function isValidCivilDate(dateString: string): boolean {
  const match = ISO_CIVIL_DATE_PATTERN.exec(dateString.trim());
  if (!match) return false;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    !Number.isNaN(utcDate.getTime()) &&
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Extrai o dia do mês (1..31) de uma data civil no formato YYYY-MM-DD.
 */
export function extractCivilDateDay(dateString: string): number | null {
  const match = ISO_CIVIL_DATE_PATTERN.exec(dateString.trim());
  if (!match) return null;
  const day = Number.parseInt(match[3], 10);
  return Number.isFinite(day) ? day : null;
}

function getDaysInCivilMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function formatUtcCivilKey(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calcula prévia da próxima data de ocorrência preservando a âncora civil de `startDate`,
 * espelhando a lógica de agenda do backend.
 */
export function previewNextOccurrenceDate(params: {
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  currentOccurrenceDate: string;
}): string {
  const startMatch = ISO_CIVIL_DATE_PATTERN.exec(params.startDate.trim());
  const currentMatch = ISO_CIVIL_DATE_PATTERN.exec(
    params.currentOccurrenceDate.trim(),
  );
  if (!startMatch || !currentMatch) {
    return params.currentOccurrenceDate;
  }

  const startMonth = Number.parseInt(startMatch[2], 10);
  const startDay = Number.parseInt(startMatch[3], 10);
  const currentYear = Number.parseInt(currentMatch[1], 10);
  const currentMonth = Number.parseInt(currentMatch[2], 10);
  const currentDay = Number.parseInt(currentMatch[3], 10);
  const step = Math.max(1, Math.trunc(params.interval));

  switch (params.frequency) {
    case "DAILY": {
      return formatUtcCivilKey(
        new Date(Date.UTC(currentYear, currentMonth - 1, currentDay + step)),
      );
    }
    case "WEEKLY": {
      return formatUtcCivilKey(
        new Date(
          Date.UTC(currentYear, currentMonth - 1, currentDay + step * 7),
        ),
      );
    }
    case "MONTHLY": {
      const totalMonths = currentYear * 12 + (currentMonth - 1) + step;
      const targetYear = Math.floor(totalMonths / 12);
      const targetMonth = (totalMonths % 12) + 1;
      const clampedDay = Math.min(
        startDay,
        getDaysInCivilMonth(targetYear, targetMonth),
      );
      return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
    }
    case "YEARLY": {
      const targetYear = currentYear + step;
      const clampedDay = Math.min(
        startDay,
        getDaysInCivilMonth(targetYear, startMonth),
      );
      return `${String(targetYear).padStart(4, "0")}-${String(startMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
    }
  }
}
