import { JobExecutionLock } from "../../../../shared/application/concurrency/job-execution-lock.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { ProcessDueRecurringTransactionsService } from "../../application/services/process-due-recurring-transactions.service.js";
import { SAO_PAULO_TIMEZONE } from "../../domain/services/recurrence-schedule.calculator.js";

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const SCHEDULE_HOUR = 3;

export function getSaoPauloDailyClockParts(now: Date): {
  dateKey: string;
  hour: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map = new Map(parts.map((part) => [part.type, part.value]));
  const year = map.get("year") ?? "1970";
  const month = map.get("month") ?? "01";
  const day = map.get("day") ?? "01";
  const hourStr = map.get("hour") ?? "00";

  return {
    dateKey: `${year}-${month}-${day}`,
    hour: Number(hourStr) % 24,
  };
}

/** Agendador diário às 03h (America/Sao_Paulo) para varredura de recorrências vencidas. */
export class RecurringTransactionsScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastRunDateKey: string | null = null;

  constructor(
    private readonly processDueService: Pick<ProcessDueRecurringTransactionsService, "execute">,
    private readonly logger: AppLogger,
    private readonly executionLock: JobExecutionLock = new JobExecutionLock(),
  ) {}

  start(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      void this.runIfDue(new Date());
    }, CHECK_INTERVAL_MS);
    this.timer.unref?.();

    this.logger.info({
      event: "recurring_transactions.scheduler.started",
      module: "recurring-transactions",
      message:
        "Agendador de processamento automático de recorrências iniciado para 03h (America/Sao_Paulo).",
    });
  }

  stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async runIfDue(now: Date = new Date()): Promise<boolean> {
    if (this.executionLock.isRunning) return false;

    const { dateKey, hour } = getSaoPauloDailyClockParts(now);
    if (hour !== SCHEDULE_HOUR || this.lastRunDateKey === dateKey) {
      return false;
    }

    if (!this.executionLock.tryAcquire()) return false;
    this.lastRunDateKey = dateKey;
    try {
      await this.processDueService.execute(now);
      return true;
    } catch (error) {
      this.logger.error({
        event: "recurring_transactions.scheduler.failed",
        module: "recurring-transactions",
        message: "Falha inesperada na execução agendada de transações recorrentes.",
        error,
      });
      return false;
    } finally {
      this.executionLock.release();
    }
  }
}
