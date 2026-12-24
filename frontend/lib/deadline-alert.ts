export type DeadlineAlertSeverity = "red" | "orange" | "yellow";

export interface DeadlineAlertInfo {
  severity: DeadlineAlertSeverity;
  daysRemaining: number;
  formattedDate: string;
  shortLabel: string;
  title: string;
  description: string;
}

const DATE_PREFIX_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;
const MS_PER_DAY = 86_400_000;

function parseCivilDateParts(
  targetDate: string,
): { year: number; month: number; day: number } | null {
  const match = DATE_PREFIX_PATTERN.exec(targetDate.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  return { year, month, day };
}

export function formatTargetDateBR(targetDate: string): string {
  const parts = parseCivilDateParts(targetDate);
  if (!parts) return targetDate;
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  return `${dd}/${mm}/${parts.year}`;
}

export function getDeadlineAlert(
  targetDate: string | null | undefined,
  options: { isActive: boolean; entityLabel: "meta" | "grupo"; now?: Date },
): DeadlineAlertInfo | null {
  if (!options.isActive || !targetDate) return null;

  const parts = parseCivilDateParts(targetDate);
  if (!parts) return null;

  const now = options.now ?? new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  const daysRemaining = Math.round((targetUtc - todayUtc) / MS_PER_DAY);

  if (daysRemaining > 30) return null;

  const formattedDate = formatTargetDateBR(targetDate);
  const entityRef = options.entityLabel === "meta" ? "desta meta" : "deste grupo";

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    const dayWord = overdueDays === 1 ? "dia" : "dias";
    return {
      severity: "red",
      daysRemaining,
      formattedDate,
      shortLabel: `Prazo vencido há ${overdueDays} ${dayWord}`,
      title: "Prazo vencido",
      description: `O prazo ${entityRef} (${formattedDate}) venceu há ${overdueDays} ${dayWord}.`,
    };
  }

  if (daysRemaining === 0) {
    return {
      severity: "red",
      daysRemaining,
      formattedDate,
      shortLabel: "Prazo vence hoje",
      title: "Prazo vence hoje",
      description: `O prazo ${entityRef} vence hoje (${formattedDate}).`,
    };
  }

  const dayWord = daysRemaining === 1 ? "dia" : "dias";
  const verb = daysRemaining === 1 ? "Falta" : "Faltam";

  if (daysRemaining <= 7) {
    return {
      severity: "red",
      daysRemaining,
      formattedDate,
      shortLabel: `${verb} ${daysRemaining} ${dayWord} para o prazo`,
      title: "Prazo em até 1 semana",
      description: `${verb} ${daysRemaining} ${dayWord} para o prazo ${entityRef} (${formattedDate}).`,
    };
  }

  if (daysRemaining <= 15) {
    return {
      severity: "orange",
      daysRemaining,
      formattedDate,
      shortLabel: `${verb} ${daysRemaining} ${dayWord} para o prazo`,
      title: "Prazo em até 15 dias",
      description: `${verb} ${daysRemaining} ${dayWord} para o prazo ${entityRef} (${formattedDate}).`,
    };
  }

  return {
    severity: "yellow",
    daysRemaining,
    formattedDate,
    shortLabel: `${verb} ${daysRemaining} ${dayWord} para o prazo`,
    title: "Prazo em até 1 mês",
    description: `${verb} ${daysRemaining} ${dayWord} para o prazo ${entityRef} (${formattedDate}).`,
  };
}
