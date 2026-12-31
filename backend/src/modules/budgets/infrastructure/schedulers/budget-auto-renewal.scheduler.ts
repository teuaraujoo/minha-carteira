import { JobExecutionLock } from "../../../../shared/application/concurrency/job-execution-lock.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { AutoRenewBudgetsService } from "../../application/services/auto-renew-budgets.service.js";
import { BUDGET_AUTO_RENEWAL_TIMEZONE } from "../../domain/entities/budget.entity.js";

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const SCHEDULE_HOUR = 0;

export function getBudgetRenewalSaoPauloClockParts(now: Date): {
  dateKey: string;
  hour: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUDGET_AUTO_RENEWAL_TIMEZONE,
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

/** Agendador diário às 00h (America/Sao_Paulo) para renovação automática de orçamentos mensais. */
export class BudgetAutoRenewalScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastRunDateKey: string | null = null;

  constructor(
    private readonly autoRenewService: Pick<AutoRenewBudgetsService, "renewAllActiveUsers">,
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
      event: "budgets.auto_renewal.scheduler.started",
      module: "budgets",
      message:
        "Agendador de renovação automática de orçamentos iniciado para 00h (America/Sao_Paulo).",
    });
  }

  stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async runIfDue(now: Date = new Date()): Promise<boolean> {
    if (this.executionLock.isRunning) return false;

    const { dateKey, hour } = getBudgetRenewalSaoPauloClockParts(now);
    if (hour !== SCHEDULE_HOUR || this.lastRunDateKey === dateKey) {
      return false;
    }

    if (!this.executionLock.tryAcquire()) return false;
    this.lastRunDateKey = dateKey;
    try {
      await this.autoRenewService.renewAllActiveUsers(now);
      return true;
    } catch (error) {
      this.logger.error({
        event: "budgets.auto_renewal.scheduler.failed",
        module: "budgets",
        message: "Falha inesperada na execução agendada de renovação automática de orçamentos.",
        error,
      });
      return false;
    } finally {
      this.executionLock.release();
    }
  }
}
