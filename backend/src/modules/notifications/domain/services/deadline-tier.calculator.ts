export type DeadlineTier = "overdue" | "today" | "7d" | "15d" | "30d";

const MS_PER_DAY = 86_400_000;

/** Retorna a diferença em dias civis (UTC) entre `targetDate` e `now` ignorando horas/fuso. */
export function calculateCivilDaysRemaining(targetDate: Date, now: Date = new Date()): number {
  const targetMidnightUtc = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
  );
  const currentMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Math.round((targetMidnightUtc - currentMidnightUtc) / MS_PER_DAY);
}

/** Classifica a faixa de urgência de prazo (até 30 dias) com base em data civil UTC. */
export function resolveDeadlineTier(targetDate: Date, now: Date = new Date()): DeadlineTier | null {
  const daysRemaining = calculateCivilDaysRemaining(targetDate, now);
  if (daysRemaining < 0) return "overdue";
  if (daysRemaining === 0) return "today";
  if (daysRemaining <= 7) return "7d";
  if (daysRemaining <= 15) return "15d";
  if (daysRemaining <= 30) return "30d";
  return null;
}

/** Formata uma data UTC no padrão YYYY-MM-DD. */
export function formatUtcDateKey(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
