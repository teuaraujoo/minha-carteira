import type { DashboardPendingDueState } from "@/services/dashboard.service";

export const PORTUGUESE_MONTH_ABBR = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

export const PENDING_DUE_STATE_META: Record<
  DashboardPendingDueState,
  {
    label: string;
    badgeVariant: "destructive" | "warning" | "muted";
  }
> = {
  OVERDUE: {
    label: "Atrasada",
    badgeVariant: "destructive",
  },
  TODAY: {
    label: "Hoje",
    badgeVariant: "warning",
  },
  UPCOMING: {
    label: "Próxima",
    badgeVariant: "muted",
  },
};

/** Formata ano e mês no formato YYYY-MM para consulta da API. */
export function formatCompetenceParam(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Retorna o rótulo abreviado do mês para o eixo X do gráfico (ex.: "Jul/26"). */
export function formatMonthShortLabel(year: number, month: number): string {
  const abbr = PORTUGUESE_MONTH_ABBR[month - 1] ?? String(month).padStart(2, "0");
  const shortYear = String(year).slice(-2);
  return `${abbr}/${shortYear}`;
}

/** Formata a variação percentual mês a mês com sinal explícito ou texto de base ausente. */
export function formatPercentageChange(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "Sem base anterior";
  }

  const formatted = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));

  if (value > 0) return `+${formatted}%`;
  if (value < 0) return `-${formatted}%`;
  return "0,0%";
}
