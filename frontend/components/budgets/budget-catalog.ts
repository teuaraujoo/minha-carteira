import type { BudgetAlertStatus } from "@/services/budgets.service";

export const BUDGET_WARNING_THRESHOLD_PERCENT = 80;

const PORTUGUESE_MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export const BUDGET_ALERT_STATUS_META: Record<
  BudgetAlertStatus,
  {
    label: string;
    badgeVariant: "success" | "warning" | "destructive";
    barClassName: string;
    percentClassName: string;
  }
> = {
  ON_TRACK: {
    label: "No limite",
    badgeVariant: "success",
    barClassName: "bg-emerald-600 dark:bg-emerald-500",
    percentClassName: "text-emerald-700 dark:text-emerald-400",
  },
  WARNING: {
    label: "Atenção",
    badgeVariant: "warning",
    barClassName: "bg-amber-500 dark:bg-amber-400",
    percentClassName: "text-amber-700 dark:text-amber-400",
  },
  EXCEEDED: {
    label: "Estourado",
    badgeVariant: "destructive",
    barClassName: "bg-rose-600 dark:bg-rose-500",
    percentClassName: "text-rose-600 dark:text-rose-400",
  },
};

export function formatCompetenceLabel(year: number, month: number): string {
  const monthName = PORTUGUESE_MONTH_NAMES[month - 1] ?? String(month);
  return `${monthName} ${year}`;
}

export function formatFriendlyCompetenceLabel(year: number, month: number): string {
  const monthName = PORTUGUESE_MONTH_NAMES[month - 1] ?? String(month);
  return `${monthName} de ${year}`;
}

export function formatBudgetPercentage(value: number): string {
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

export function shiftCompetence(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const shifted = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
  };
}
