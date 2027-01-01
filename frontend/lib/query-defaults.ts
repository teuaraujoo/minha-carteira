import type { ListBudgetsParams } from "@/services/budgets.service";
import type { ListRecurringTransactionsParams } from "@/services/recurring-transactions.service";
import type { ListTransactionsParams } from "@/services/transactions.service";

export const DASHBOARD_MONTHS_WINDOW = 6;
export const DEFAULT_LIST_PAGE_SIZE = 50;

export interface CompetenceYearMonth {
  year: number;
  month: number;
}

/** Retorna a competência atual no fuso horário de São Paulo (evitando divergência entre servidor e navegador). */
export function getCurrentSaoPauloCompetence(): CompetenceYearMonth {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);

  if (Number.isFinite(year) && Number.isFinite(month) && month >= 1 && month <= 12) {
    return { year, month };
  }

  const now = new Date();
  return {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
  };
}

/** Formata competência como YYYY-MM para o endpoint do dashboard. */
export function formatYearMonthCompetence(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Parâmetros padrão estáveis da listagem de transações (compartilhados entre SSR e cliente). */
export const DEFAULT_TRANSACTIONS_QUERY_PARAMS: ListTransactionsParams = {
  page: 1,
  pageSize: DEFAULT_LIST_PAGE_SIZE,
  sortBy: "transactionDate",
  sortOrder: "desc",
};

/** Parâmetros padrão estáveis da listagem de recorrências (compartilhados entre SSR e cliente). */
export const DEFAULT_RECURRING_QUERY_PARAMS: ListRecurringTransactionsParams = {
  page: 1,
  pageSize: DEFAULT_LIST_PAGE_SIZE,
  status: "ACTIVE",
  sortBy: "nextRunDate",
  sortOrder: "asc",
};

/** Constrói parâmetros estáveis da listagem de orçamentos para uma competência. */
export function buildDefaultBudgetsQueryParams(
  year: number,
  month: number,
): ListBudgetsParams {
  return {
    year,
    month,
    page: 1,
    pageSize: DEFAULT_LIST_PAGE_SIZE,
    alertStatus: "ALL",
    sortBy: "usagePercentage",
    sortOrder: "desc",
  };
}
