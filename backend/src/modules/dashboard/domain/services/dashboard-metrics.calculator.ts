import { DashboardPendingDueState } from "../enums/dashboard.enums.js";
import type {
  DashboardCompetenceInfo,
  DashboardCompetenceSlot,
  DashboardCompetenceWindow,
} from "../interfaces/dashboard.interfaces.js";

export const DASHBOARD_MIN_YEAR = 2000;
export const DASHBOARD_MAX_YEAR = 2100;
export const DASHBOARD_MIN_MONTH = 1;
export const DASHBOARD_MAX_MONTH = 12;
export const DASHBOARD_MIN_MONTHS_WINDOW = 3;
export const DASHBOARD_MAX_MONTHS_WINDOW = 12;
export const DASHBOARD_DEFAULT_MONTHS_WINDOW = 6;

const COMPETENCE_PATTERN = /^(\d{4})-(\d{2})$/;

/** Formata ano e mês no padrão YYYY-MM. */
export function formatCompetence(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Arredonda valores monetários para 2 casas decimais evitando ruído de ponto flutuante. */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError("O valor monetário informado para o dashboard é inválido.");
  }
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return Number(normalized.toFixed(2));
}

/** Resolve a competência alvo e a competência imediatamente anterior em UTC. */
export function resolveDashboardCompetence(
  competence?: string,
  now: Date = new Date(),
): DashboardCompetenceInfo {
  let year: number;
  let month: number;

  if (competence !== undefined) {
    const match = COMPETENCE_PATTERN.exec(competence.trim());
    if (!match) {
      throw new RangeError("A competência deve seguir o formato YYYY-MM.");
    }
    year = Number.parseInt(match[1]!, 10);
    month = Number.parseInt(match[2]!, 10);
  } else {
    if (Number.isNaN(now.getTime())) {
      throw new TypeError("A data de referência do dashboard é inválida.");
    }
    year = now.getUTCFullYear();
    month = now.getUTCMonth() + 1;
  }

  if (!Number.isInteger(year) || year < DASHBOARD_MIN_YEAR || year > DASHBOARD_MAX_YEAR) {
    throw new RangeError(
      `O ano da competência deve estar entre ${DASHBOARD_MIN_YEAR} e ${DASHBOARD_MAX_YEAR}.`,
    );
  }
  if (!Number.isInteger(month) || month < DASHBOARD_MIN_MONTH || month > DASHBOARD_MAX_MONTH) {
    throw new RangeError(
      `O mês da competência deve estar entre ${DASHBOARD_MIN_MONTH} e ${DASHBOARD_MAX_MONTH}.`,
    );
  }

  const prevDate = new Date(Date.UTC(year, month - 2, 1));
  const previousYear = prevDate.getUTCFullYear();
  const previousMonth = prevDate.getUTCMonth() + 1;

  return {
    year,
    month,
    competence: formatCompetence(year, month),
    previousYear,
    previousMonth,
    previousCompetence: formatCompetence(previousYear, previousMonth),
  };
}

/** Constrói a janela contígua de meses em ordem cronológica crescente encerrando na competência alvo. */
export function buildCompetenceWindow(
  endYear: number,
  endMonth: number,
  months: number,
): DashboardCompetenceWindow {
  if (
    !Number.isInteger(months) ||
    months < DASHBOARD_MIN_MONTHS_WINDOW ||
    months > DASHBOARD_MAX_MONTHS_WINDOW
  ) {
    throw new RangeError(
      `A janela de meses deve ser um inteiro entre ${DASHBOARD_MIN_MONTHS_WINDOW} e ${DASHBOARD_MAX_MONTHS_WINDOW}.`,
    );
  }

  const slots: DashboardCompetenceSlot[] = [];
  for (let offset = -(months - 1); offset <= 0; offset += 1) {
    const slotDate = new Date(Date.UTC(endYear, endMonth - 1 + offset, 1));
    const slotYear = slotDate.getUTCFullYear();
    const slotMonth = slotDate.getUTCMonth() + 1;
    slots.push({
      competence: formatCompetence(slotYear, slotMonth),
      year: slotYear,
      month: slotMonth,
    });
  }

  const oldest = slots[0]!;
  const rangeStart = new Date(Date.UTC(oldest.year, oldest.month - 1, 1));
  const rangeEndExclusive = new Date(Date.UTC(endYear, endMonth, 1));

  return {
    slots,
    rangeStart,
    rangeEndExclusive,
  };
}

/** Calcula variação percentual mês a mês com 1 casa decimal, retornando null quando a base é zero. */
export function calculatePercentageChange(
  current: number,
  previous: number,
): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) {
    return null;
  }
  const rawPercentage = ((current - previous) / previous) * 100;
  const rounded = Number(rawPercentage.toFixed(1));
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
}

/** Classifica a urgência de uma transação pendente em relação à data civil atual (UTC YYYY-MM-DD). */
export function classifyPendingDueState(
  transactionDate: string,
  todayCivilDate: string,
): DashboardPendingDueState {
  if (transactionDate < todayCivilDate) {
    return DashboardPendingDueState.OVERDUE;
  }
  if (transactionDate === todayCivilDate) {
    return DashboardPendingDueState.TODAY;
  }
  return DashboardPendingDueState.UPCOMING;
}
