import { JobExecutionLock } from "../../../../shared/application/concurrency/job-execution-lock.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import type { PurgeInactiveAccountsService } from "../../application/services/purge-inactive-accounts.service.js";

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const SCHEDULE_TIMEZONE = "America/Sao_Paulo";
const SCHEDULE_DAYS = new Set([1, 16]);
const SCHEDULE_HOUR = 12;

export function getSaoPauloClockParts(now: Date): {
  dateKey: string;
  day: number;
  hour: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHEDULE_TIMEZONE,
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
  const dayStr = map.get("day") ?? "01";
  const hourStr = map.get("hour") ?? "00";

  return {
    dateKey: `${year}-${month}-${dayStr}`,
    day: Number(dayStr),
    hour: Number(hourStr) % 24,
  };
}

export class InactiveAccountsPurgeScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastRunDateKey: string | null = null;

  constructor(
    private readonly purgeService: Pick<PurgeInactiveAccountsService, "purgeExpiredAccounts">,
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
      event: "users.purge_scheduler.started",
      module: "users",
      message: "Agendador de exclusão de contas inativas (>30 dias) iniciado para os dias 1 e 16 às 12h (America/Sao_Paulo).",
    });
  }

  stop(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async runIfDue(now: Date = new Date()): Promise<boolean> {
    if (this.executionLock.isRunning) return false;

    const { dateKey, day, hour } = getSaoPauloClockParts(now);
    if (!SCHEDULE_DAYS.has(day) || hour !== SCHEDULE_HOUR || this.lastRunDateKey === dateKey) {
      return false;
    }

    if (!this.executionLock.tryAcquire()) return false;
    this.lastRunDateKey = dateKey;
    try {
      await this.purgeService.purgeExpiredAccounts(now);
      return true;
    } catch (error) {
      this.logger.error({
        event: "users.purge_scheduler.failed",
        module: "users",
        message: "Falha inesperada na execução agendada de expurgo de contas inativas.",
        error,
      });
      return false;
    } finally {
      this.executionLock.release();
    }
  }
}
