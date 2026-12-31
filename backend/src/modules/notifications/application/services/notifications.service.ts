import { randomUUID } from "node:crypto";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import {
  OperationalFailureSeverity,
  OperationalFailureSource,
  extractOperationalErrorCode,
  sanitizeOperationalErrorMessage,
  type IOperationalFailureRecorder,
} from "../../../../shared/application/observability/operational-failure-recorder.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import type { Notification, NotificationPreference } from "../../domain/entities/notification.entity.js";
import {
  NotificationActionType,
  NotificationCategory,
  NotificationType,
} from "../../domain/enums/notification.enums.js";
import type {
  CreateNotificationRecordInput,
  INotificationRepository,
  UpdateNotificationPreferencePatch,
} from "../../domain/interfaces/notification-repository.interface.js";
import {
  calculateCivilDaysRemaining,
  formatUtcDateKey,
  resolveDeadlineTier,
  type DeadlineTier,
} from "../../domain/services/deadline-tier.calculator.js";
import type {
  EmitNotificationInput,
  NotificationDto,
  NotificationListDataDto,
  NotificationPreferencesDto,
} from "../dto/notification.dto.js";

const TIME_EVAL_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_COOLDOWN_USERS = 5000;
const DEADLINE_WINDOW_DAYS = 30;
const MAX_TITLE_LENGTH = 120;
const MAX_MESSAGE_LENGTH = 400;
const MAX_DEDUPE_KEY_LENGTH = 160;
const MAX_ACTION_URL_LENGTH = 255;

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatMoneyBrl(value: number): string {
  return brlFormatter.format(value);
}

function formatCivilDateBr(civilDate: string): string {
  const [year, month, day] = civilDate.split("-");
  if (!year || !month || !day) return civilDate;
  return `${day}/${month}/${year}`;
}

function sanitizeInternalActionUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed.slice(0, MAX_ACTION_URL_LENGTH);
}

function clampText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 1)}…` : trimmed;
}

function toNotificationDto(entity: Notification): NotificationDto {
  return {
    id: entity.id,
    userId: entity.userId,
    category: entity.category,
    type: entity.type,
    title: entity.title,
    message: entity.message,
    actionUrl: entity.actionUrl,
    actionType: entity.actionType,
    actionEntityId: entity.actionEntityId,
    actionResolved: entity.actionResolved,
    metadata: entity.metadata,
    dedupeKey: entity.dedupeKey,
    readAt: entity.readAt ? entity.readAt.toISOString() : null,
    createdAt: entity.createdAt.toISOString(),
  };
}

function toPreferencesDto(pref: NotificationPreference): NotificationPreferencesDto {
  return {
    socialEnabled: pref.socialEnabled,
    goalsGroupsEnabled: pref.goalsGroupsEnabled,
    financeEnabled: pref.financeEnabled,
    securityEnabled: pref.securityEnabled,
    soundEnabled: pref.soundEnabled,
    updatedAt: pref.updatedAt.toISOString(),
  };
}

function buildDeadlineCopy(
  entityLabel: "Meta" | "Grupo",
  name: string,
  tier: DeadlineTier,
  daysRemaining: number,
): { title: string; message: string } {
  switch (tier) {
    case "overdue":
      return {
        title: `${entityLabel} com prazo vencido`,
        message: `O prazo de "${name}" venceu há ${Math.abs(daysRemaining)} dia(s).`,
      };
    case "today":
      return {
        title: `${entityLabel} vence hoje`,
        message: `O prazo de "${name}" termina hoje.`,
      };
    case "7d":
      return {
        title: `${entityLabel} vence em até 7 dias`,
        message: `Faltam ${daysRemaining} dia(s) para o prazo de "${name}".`,
      };
    case "15d":
      return {
        title: `${entityLabel} vence em até 15 dias`,
        message: `Faltam ${daysRemaining} dia(s) para o prazo de "${name}".`,
      };
    case "30d":
      return {
        title: `${entityLabel} se aproxima do prazo`,
        message: `Faltam ${daysRemaining} dia(s) para o prazo de "${name}".`,
      };
  }
}

export class NotificationsService {
  private readonly lastTimeEvalByUser = new Map<string, number>();

  constructor(
    private readonly repository: INotificationRepository,
    private readonly logger: AppLogger,
    private readonly failureRecorder?: IOperationalFailureRecorder,
  ) {}

  async emit(input: EmitNotificationInput): Promise<void> {
    try {
      const preferences = await this.repository.getPreferences(input.userId);
      if (!preferences.isCategoryEnabled(input.category)) {
        return;
      }

      const record = this.buildRecordInput(input);
      await this.repository.create(record);
    } catch (error) {
      this.logger.warn({
        event: "notifications.emit-failed",
        module: "notifications",
        message: "Falha ao emitir notificação in-app",
        context: { operation: "emit", userId: input.userId },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "emit",
        userId: input.userId,
        entityType: input.actionType ?? null,
        entityId: input.actionEntityId ?? null,
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
        metadata: {
          category: input.category,
          type: input.type,
          dedupeKey: input.dedupeKey ?? null,
        },
      });
    }
  }

  async emitMany(inputs: EmitNotificationInput[]): Promise<void> {
    if (inputs.length === 0) return;

    try {
      const uniqueUserIds = Array.from(new Set(inputs.map((item) => item.userId)));
      const preferencesEntries = await Promise.all(
        uniqueUserIds.map(async (userId) => [userId, await this.repository.getPreferences(userId)] as const),
      );
      const preferencesByUser = new Map<string, NotificationPreference>(preferencesEntries);

      const records: CreateNotificationRecordInput[] = [];
      for (const item of inputs) {
        const pref = preferencesByUser.get(item.userId);
        if (!pref || !pref.isCategoryEnabled(item.category)) {
          continue;
        }
        records.push(this.buildRecordInput(item));
      }

      if (records.length > 0) {
        await this.repository.createManyIgnoreDuplicates(records);
      }
    } catch (error) {
      this.logger.warn({
        event: "notifications.emit-failed",
        module: "notifications",
        message: "Falha ao emitir notificações em lote",
        context: { operation: "emitMany", count: inputs.length },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "emitMany",
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
        metadata: { count: inputs.length },
      });
    }
  }

  async resolveAction(params: {
    userId: string;
    actionType: NotificationActionType;
    actionEntityId: string;
  }): Promise<void> {
    try {
      await this.repository.resolveActionNotifications({
        userId: params.userId,
        actionType: params.actionType,
        actionEntityId: params.actionEntityId,
        resolvedAt: new Date(),
      });
    } catch (error) {
      this.logger.warn({
        event: "notifications.emit-failed",
        module: "notifications",
        message: "Falha ao marcar notificação acionável como resolvida",
        context: { operation: "resolveAction", userId: params.userId },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "resolveAction",
        userId: params.userId,
        entityType: params.actionType,
        entityId: params.actionEntityId,
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
      });
    }
  }

  async checkBudgetThresholdsForExpense(params: {
    userId: string;
    categoryId: string;
    transactionDate: Date;
  }): Promise<void> {
    try {
      const preferences = await this.repository.getPreferences(params.userId);
      if (!preferences.financeEnabled) {
        return;
      }

      const year = params.transactionDate.getUTCFullYear();
      const month = params.transactionDate.getUTCMonth() + 1;
      const usage = await this.repository.findBudgetUsageForCategoryAndCompetence(
        params.userId,
        params.categoryId,
        year,
        month,
      );
      if (!usage) {
        return;
      }

      const competenceLabel = `${String(month).padStart(2, "0")}/${year}`;
      if (usage.usagePercentage >= 100) {
        await this.repository.create(
          this.buildRecordInput({
            userId: params.userId,
            category: NotificationCategory.FINANCE,
            type: NotificationType.BUDGET_EXCEEDED_100,
            title: "Orçamento estourado",
            message: `O orçamento de "${usage.categoryName}" (${competenceLabel}) atingiu ${usage.usagePercentage}% do limite (${formatMoneyBrl(usage.spentAmount)} de ${formatMoneyBrl(usage.limitAmount)}).`,
            actionUrl: "/budgets",
            dedupeKey: `budget:100:${usage.budgetId}`,
            metadata: {
              budgetId: usage.budgetId,
              categoryId: usage.categoryId,
              year,
              month,
              usagePercentage: usage.usagePercentage,
            },
          }),
        );
        return;
      }

      if (usage.usagePercentage >= 80) {
        await this.repository.create(
          this.buildRecordInput({
            userId: params.userId,
            category: NotificationCategory.FINANCE,
            type: NotificationType.BUDGET_WARNING_80,
            title: "Orçamento próximo do limite",
            message: `O orçamento de "${usage.categoryName}" (${competenceLabel}) atingiu ${usage.usagePercentage}% do limite (${formatMoneyBrl(usage.spentAmount)} de ${formatMoneyBrl(usage.limitAmount)}).`,
            actionUrl: "/budgets",
            dedupeKey: `budget:80:${usage.budgetId}`,
            metadata: {
              budgetId: usage.budgetId,
              categoryId: usage.categoryId,
              year,
              month,
              usagePercentage: usage.usagePercentage,
            },
          }),
        );
      }
    } catch (error) {
      this.logger.warn({
        event: "notifications.emit-failed",
        module: "notifications",
        message: "Falha ao avaliar alertas de limite de orçamento",
        context: { operation: "checkBudgetThresholdsForExpense", userId: params.userId },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "checkBudgetThresholdsForExpense",
        userId: params.userId,
        entityType: "category",
        entityId: params.categoryId,
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
      });
    }
  }

  /** Emite notificação in-app informando a geração automática de lançamentos recorrentes. */
  async notifyRecurringTransactionGenerated(params: {
    userId: string;
    recurringTransactionId: string;
    recurringName: string;
    occurrenceDate: string;
    count: number;
    totalAmount: number;
    type: string;
  }): Promise<void> {
    const formattedDate = formatCivilDateBr(params.occurrenceDate);
    const formattedAmount = formatMoneyBrl(params.totalAmount);
    const isSingle = params.count === 1;
    const isTransfer = params.type === "TRANSFER";

    const title = isTransfer
      ? isSingle
        ? "Transferência recorrente gerada"
        : "Transferências recorrentes geradas"
      : isSingle
        ? "Lançamento recorrente gerado"
        : "Lançamentos recorrentes gerados";

    const message = isTransfer
      ? isSingle
        ? `A transferência "${params.recurringName}" (${formattedDate}) foi lançada como pendente no valor de ${formattedAmount}.`
        : `${params.count} ocorrências da transferência "${params.recurringName}" (até ${formattedDate}) foram lançadas como pendentes (${formattedAmount}).`
      : isSingle
        ? `"${params.recurringName}" (${formattedDate}) foi lançado como pendente no valor de ${formattedAmount}.`
        : `${params.count} ocorrências de "${params.recurringName}" (até ${formattedDate}) foram lançadas como pendentes (${formattedAmount}).`;

    await this.emit({
      userId: params.userId,
      category: NotificationCategory.FINANCE,
      type: NotificationType.RECURRING_TRANSACTION_GENERATED,
      title,
      message,
      actionUrl: "/transactions",
      dedupeKey: `recurring-generated:${params.recurringTransactionId}:${params.occurrenceDate}`,
      metadata: {
        recurringTransactionId: params.recurringTransactionId,
        occurrenceDate: params.occurrenceDate,
        count: params.count,
        totalAmount: params.totalAmount,
        type: params.type,
      },
    });
  }

  async evaluateTimeBasedNotifications(userId: string, now: Date = new Date()): Promise<void> {
    const nowMs = now.getTime();
    const lastEvalMs = this.lastTimeEvalByUser.get(userId);
    if (lastEvalMs !== undefined && nowMs - lastEvalMs < TIME_EVAL_COOLDOWN_MS) {
      return;
    }

    try {
      const preferences = await this.repository.getPreferences(userId);
      if (!preferences.goalsGroupsEnabled && !preferences.financeEnabled) {
        this.recordCooldownTimestamp(userId, nowMs);
        return;
      }

      const todayEndUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
      );
      const maxDeadlineDate = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate() + DEADLINE_WINDOW_DAYS,
          23,
          59,
          59,
          999,
        ),
      );
      const todayKey = formatUtcDateKey(now);

      const recordsToCreate: CreateNotificationRecordInput[] = [];

      if (preferences.goalsGroupsEnabled) {
        const [goals, groups] = await Promise.all([
          this.repository.findGoalsWithUpcomingDeadline(userId, maxDeadlineDate),
          this.repository.findGroupsWithUpcomingDeadline(userId, maxDeadlineDate),
        ]);

        for (const goal of goals) {
          const tier = resolveDeadlineTier(goal.targetDate, now);
          if (!tier) continue;
          const daysRemaining = calculateCivilDaysRemaining(goal.targetDate, now);
          const copy = buildDeadlineCopy("Meta", goal.name, tier, daysRemaining);
          const targetKey = formatUtcDateKey(goal.targetDate);
          recordsToCreate.push(
            this.buildRecordInput({
              userId,
              category: NotificationCategory.GOALS_GROUPS,
              type: NotificationType.GOAL_DEADLINE_APPROACHING,
              title: copy.title,
              message: copy.message,
              actionUrl: `/goals/${goal.id}`,
              dedupeKey: `goal:deadline:${tier}:${goal.id}:${targetKey}`,
              metadata: { goalId: goal.id, tier, daysRemaining, targetDate: targetKey },
            }),
          );
        }

        for (const group of groups) {
          const tier = resolveDeadlineTier(group.targetDate, now);
          if (!tier) continue;
          const daysRemaining = calculateCivilDaysRemaining(group.targetDate, now);
          const copy = buildDeadlineCopy("Grupo", group.name, tier, daysRemaining);
          const targetKey = formatUtcDateKey(group.targetDate);
          recordsToCreate.push(
            this.buildRecordInput({
              userId,
              category: NotificationCategory.GOALS_GROUPS,
              type: NotificationType.GROUP_DEADLINE_APPROACHING,
              title: copy.title,
              message: copy.message,
              actionUrl: `/groups/${group.id}`,
              dedupeKey: `group:deadline:${tier}:${group.id}:${targetKey}`,
              metadata: { groupId: group.id, tier, daysRemaining, targetDate: targetKey },
            }),
          );
        }
      }

      if (preferences.financeEnabled) {
        const pendingTxs = await this.repository.findPendingTransactionsDueUpTo(userId, todayEndUtc);
        for (const tx of pendingTxs) {
          const daysRemaining = calculateCivilDaysRemaining(tx.transactionDate, now);
          if (daysRemaining > 0) continue;
          const bucket = daysRemaining === 0 ? "today" : "overdue";
          const txDateKey = formatUtcDateKey(tx.transactionDate);
          recordsToCreate.push(
            this.buildRecordInput({
              userId,
              category: NotificationCategory.FINANCE,
              type: NotificationType.TRANSACTION_PENDING_DUE,
              title: bucket === "today" ? "Transação pendente vence hoje" : "Transação pendente atrasada",
              message:
                bucket === "today"
                  ? `A transação "${tx.description}" (${formatMoneyBrl(tx.amount)}) vence hoje.`
                  : `A transação "${tx.description}" (${formatMoneyBrl(tx.amount)}) está atrasada há ${Math.abs(daysRemaining)} dia(s).`,
              actionUrl: "/transactions",
              dedupeKey: `tx:pending:${bucket}:${tx.id}:${bucket === "today" ? txDateKey : todayKey}`,
              metadata: {
                transactionId: tx.id,
                bucket,
                daysRemaining,
                transactionDate: txDateKey,
              },
            }),
          );
        }
      }

      if (recordsToCreate.length > 0) {
        await this.repository.createManyIgnoreDuplicates(recordsToCreate);
      }
      this.recordCooldownTimestamp(userId, nowMs);
    } catch (error) {
      this.logger.warn({
        event: "notifications.time-eval-failed",
        module: "notifications",
        message: "Falha ao avaliar notificações baseadas em prazo",
        context: { operation: "evaluateTimeBasedNotifications", userId },
        error,
      });
      await this.failureRecorder?.record({
        source: OperationalFailureSource.NOTIFICATION,
        severity: OperationalFailureSeverity.WARNING,
        operation: "evaluateTimeBasedNotifications",
        userId,
        errorCode: extractOperationalErrorCode(error),
        errorMessage: sanitizeOperationalErrorMessage(error),
      });
    }
  }

  async listNotifications(params: {
    userId: string;
    unreadOnly?: boolean;
    page: number;
    pageSize: number;
    offset: number;
  }): Promise<{ data: NotificationListDataDto; meta: PaginationMeta }> {
    await this.evaluateTimeBasedNotifications(params.userId);

    const result = await this.repository.listByUser({
      userId: params.userId,
      ...(params.unreadOnly !== undefined ? { unreadOnly: params.unreadOnly } : {}),
      offset: params.offset,
      limit: params.pageSize,
    });

    return {
      data: {
        items: result.items.map(toNotificationDto),
        unreadCount: result.unreadCount,
      },
      meta: createPaginationMeta(
        { page: params.page, pageSize: params.pageSize, offset: params.offset },
        result.total,
      ),
    };
  }

  async markAsRead(params: { userId: string; notificationId: string }): Promise<NotificationDto> {
    const updated = await this.repository.markAsRead(params.notificationId, params.userId, new Date());
    if (!updated) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Notificação não encontrada.",
      });
    }
    return toNotificationDto(updated);
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const updatedCount = await this.repository.markAllAsRead(userId, new Date());
    return { updatedCount };
  }

  async deleteNotification(params: { userId: string; notificationId: string }): Promise<void> {
    const deleted = await this.repository.deleteByIdAndUser(params.notificationId, params.userId);
    if (!deleted) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Notificação não encontrada.",
      });
    }
  }

  async getPreferences(userId: string): Promise<NotificationPreferencesDto> {
    const preferences = await this.repository.getPreferences(userId);
    return toPreferencesDto(preferences);
  }

  async updatePreferences(
    userId: string,
    patch: UpdateNotificationPreferencePatch,
  ): Promise<NotificationPreferencesDto> {
    const updated = await this.repository.upsertPreferences(userId, patch);
    // Invalida cooldown para que categorias recém-habilitadas sejam reavaliadas na próxima listagem.
    this.lastTimeEvalByUser.delete(userId);
    this.logger.info({
      event: "notifications.preferences.updated",
      module: "notifications",
      message: "Preferências de notificações atualizadas",
      context: { operation: "updatePreferences", userId },
    });
    return toPreferencesDto(updated);
  }

  private recordCooldownTimestamp(userId: string, timestampMs: number): void {
    if (this.lastTimeEvalByUser.size >= MAX_COOLDOWN_USERS && !this.lastTimeEvalByUser.has(userId)) {
      const oldestKey = this.lastTimeEvalByUser.keys().next().value;
      if (oldestKey !== undefined) {
        this.lastTimeEvalByUser.delete(oldestKey);
      }
    }
    this.lastTimeEvalByUser.set(userId, timestampMs);
  }

  private buildRecordInput(input: EmitNotificationInput): CreateNotificationRecordInput {
    return {
      id: randomUUID(),
      userId: input.userId,
      category: input.category,
      type: input.type,
      title: clampText(input.title, MAX_TITLE_LENGTH),
      message: clampText(input.message, MAX_MESSAGE_LENGTH),
      actionUrl: sanitizeInternalActionUrl(input.actionUrl),
      actionType: input.actionType ?? null,
      actionEntityId: input.actionEntityId ?? null,
      actionResolved: false,
      metadata: input.metadata ?? null,
      dedupeKey: input.dedupeKey ? input.dedupeKey.slice(0, MAX_DEDUPE_KEY_LENGTH) : null,
    };
  }
}
