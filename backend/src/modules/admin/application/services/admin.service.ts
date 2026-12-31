import { randomUUID } from "node:crypto";
import type { PaginationMeta } from "../../../../shared/application/contracts/pagination.contract.js";
import type { JobExecutionLock } from "../../../../shared/application/concurrency/job-execution-lock.js";
import type { AppLogger } from "../../../../shared/application/logging/app-logger.js";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { createPaginationMeta } from "../../../../shared/presentation/http/pagination.js";
import type { AuthService, SendAccessInviteOutput } from "../../../auth/application/services/auth.service.js";
import type { CategoryStatus } from "../../../categories/domain/enums/category.enums.js";
import type { ProcessDueRecurringTransactionsService } from "../../../recurring-transactions/application/services/process-due-recurring-transactions.service.js";
import type { ProcessDueRecurringResult } from "../../../recurring-transactions/domain/interfaces/recurring-processing.interfaces.js";
import { StorageContextType } from "../../../storage/domain/enums/storage.enums.js";
import type { StorageOperations } from "../../../storage/domain/interfaces/storage.interfaces.js";
import type {
  PurgeInactiveAccountsService,
  PurgeInactiveAccountsSummary,
} from "../../../users/application/services/purge-inactive-accounts.service.js";
import type { UserCapabilities } from "../../../users/domain/enums/users.enums.js";
import { AdminAuditAction } from "../../domain/enums/admin.enums.js";
import type {
  AdminAuditLogsQuery,
  AdminFailuresQuery,
  AdminInvitesQuery,
  AdminRecurringHealthQuery,
  AdminUsersQuery,
  IAdminRepository,
} from "../../domain/interfaces/admin-repository.interface.js";
import type {
  AdminActionRequestContext,
  AdminAuditLogDto,
  AdminDefaultCategoryDto,
  AdminFailureItemDto,
  AdminInviteItemDto,
  AdminOverviewDto,
  AdminRecurringHealthItemDto,
  AdminSettingsDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
} from "../dto/admin.dto.js";
import type { AdminAuditService } from "./admin-audit.service.js";

export interface AdminServiceDependencies {
  repository: IAdminRepository;
  auditService: AdminAuditService;
  authService: Pick<AuthService, "sendAccessInvite">;
  processDueRecurringService: Pick<ProcessDueRecurringTransactionsService, "execute">;
  purgeInactiveAccountsService: Pick<PurgeInactiveAccountsService, "purgeExpiredAccounts">;
  recurringJobLock: JobExecutionLock;
  purgeJobLock: JobExecutionLock;
  logger: AppLogger;
  storageProvider?: Pick<StorageOperations, "getActiveFileUrl">;
}

export class AdminService {
  constructor(private readonly deps: AdminServiceDependencies) {}

  async getOverview(now: Date = new Date()): Promise<AdminOverviewDto> {
    return this.deps.repository.getOverview(now);
  }

  async getSettings(): Promise<AdminSettingsDto> {
    return this.deps.repository.getSettings();
  }

  async updateInviteOnlySetting(
    enabled: boolean,
    ctx: AdminActionRequestContext,
  ): Promise<AdminSettingsDto> {
    const previous = await this.deps.repository.getSettings();
    const updated = await this.deps.repository.setInviteOnlyEnabled(enabled, new Date());

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.SYSTEM_SETTING_UPDATED,
      targetType: "system_setting",
      targetId: "invite_only_enabled",
      metadata: {
        previousValue: previous.inviteOnlyEnabled,
        newValue: updated.inviteOnlyEnabled,
      },
      ipAddress: ctx.ipAddress,
    });

    this.deps.logger.info({
      event: "admin.action.executed",
      module: "admin",
      message: "Configuração invite_only_enabled atualizada.",
      context: { operation: "updateInviteOnlySetting", userId: ctx.actorUserId },
    });

    return updated;
  }

  async listInvites(
    query: AdminInvitesQuery,
    now: Date = new Date(),
  ): Promise<{ items: AdminInviteItemDto[]; pagination: PaginationMeta }> {
    const result = await this.deps.repository.listInvites(query, now);
    return {
      items: result.items,
      pagination: createPaginationMeta(query, result.total),
    };
  }

  async createInvite(
    email: string,
    ctx: AdminActionRequestContext,
  ): Promise<SendAccessInviteOutput> {
    const created = await this.deps.authService.sendAccessInvite({
      actorUserId: ctx.actorUserId,
      email,
    });

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.INVITE_CREATED,
      targetType: "access_invite",
      targetId: created.id,
      metadata: {
        email: created.email,
        expiresAt: created.expiresAt,
      },
      ipAddress: ctx.ipAddress,
    });

    return created;
  }

  async resendInvite(
    inviteId: string,
    ctx: AdminActionRequestContext,
  ): Promise<SendAccessInviteOutput> {
    const now = new Date();
    const existing = await this.deps.repository.findInviteById(inviteId, now);
    if (!existing) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Convite de acesso não encontrado.",
      });
    }
    if (existing.status === "USED") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este convite já foi utilizado.",
      });
    }
    if (await this.deps.repository.userExistsByEmail(existing.email)) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este e-mail já possui uma conta cadastrada.",
      });
    }

    const created = await this.deps.authService.sendAccessInvite({
      actorUserId: ctx.actorUserId,
      email: existing.email,
    });

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.INVITE_RESENT,
      targetType: "access_invite",
      targetId: created.id,
      metadata: {
        previousInviteId: existing.id,
        email: created.email,
        expiresAt: created.expiresAt,
      },
      ipAddress: ctx.ipAddress,
    });

    return created;
  }

  async revokeInvite(
    inviteId: string,
    ctx: AdminActionRequestContext,
  ): Promise<AdminInviteItemDto> {
    const now = new Date();
    const result = await this.deps.repository.revokeInvite(inviteId, now, now);
    if (result.status === "NOT_FOUND") {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Convite de acesso não encontrado.",
      });
    }
    if (result.status === "NOT_PENDING") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Apenas convites pendentes podem ser revogados.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.INVITE_REVOKED,
      targetType: "access_invite",
      targetId: result.invite.id,
      metadata: { email: result.invite.email },
      ipAddress: ctx.ipAddress,
    });

    return result.invite;
  }

  async listUsers(
    query: AdminUsersQuery,
  ): Promise<{ items: AdminUserListItemDto[]; pagination: PaginationMeta }> {
    const result = await this.deps.repository.listUsers(query);
    return {
      items: result.items,
      pagination: createPaginationMeta(query, result.total),
    };
  }

  async getUserDetail(userId: string): Promise<AdminUserDetailDto> {
    const user = await this.deps.repository.findUserDetailById(userId);
    if (!user) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário não encontrado.",
      });
    }
    return this.attachUserProfileImage(user);
  }

  private async attachUserProfileImage(user: AdminUserDetailDto): Promise<AdminUserDetailDto> {
    if (!this.deps.storageProvider) {
      return user;
    }
    try {
      const image = await this.deps.storageProvider.getActiveFileUrl(
        StorageContextType.USER_PROFILE,
        user.id,
      );
      return {
        ...user,
        profileImage: image
          ? { url: image.url, expiresAt: image.expiresAt.toISOString() }
          : null,
      };
    } catch {
      return {
        ...user,
        profileImage: null,
      };
    }
  }

  async deactivateUser(
    targetUserId: string,
    reason: string | null | undefined,
    ctx: AdminActionRequestContext,
  ): Promise<AdminUserDetailDto> {
    if (targetUserId === ctx.actorUserId) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Você não pode desativar a sua própria conta.",
      });
    }

    const normalizedReason = reason?.trim() ? reason.trim() : null;
    const result = await this.deps.repository.deactivateUserByAdmin({
      targetUserId,
      actorUserId: ctx.actorUserId,
      reason: normalizedReason,
      now: new Date(),
    });

    if (result.status === "NOT_FOUND") {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário não encontrado.",
      });
    }
    if (result.status === "ALREADY_INACTIVE") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este usuário já está inativo.",
      });
    }
    if (result.status === "LAST_ADMIN") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Não é possível desativar o último administrador ativo.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.USER_DEACTIVATED,
      targetType: "user",
      targetId: targetUserId,
      reason: normalizedReason,
      metadata: {
        revokedSessionsCount: result.revokedSessionsCount ?? 0,
      },
      ipAddress: ctx.ipAddress,
    });

    return this.attachUserProfileImage(result.user!);
  }

  async reactivateUser(
    targetUserId: string,
    ctx: AdminActionRequestContext,
  ): Promise<AdminUserDetailDto> {
    const result = await this.deps.repository.reactivateUserByAdmin({
      targetUserId,
      now: new Date(),
    });

    if (result.status === "NOT_FOUND") {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário não encontrado.",
      });
    }
    if (result.status === "ALREADY_ACTIVE") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este usuário já está ativo.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.USER_REACTIVATED,
      targetType: "user",
      targetId: targetUserId,
      ipAddress: ctx.ipAddress,
    });

    return this.attachUserProfileImage(result.user!);
  }

  async revokeUserSessions(
    targetUserId: string,
    ctx: AdminActionRequestContext,
  ): Promise<{ revokedCount: number }> {
    const result = await this.deps.repository.revokeUserSessions({
      targetUserId,
      now: new Date(),
    });

    if (!result.found) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário não encontrado.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.USER_SESSIONS_REVOKED,
      targetType: "user",
      targetId: targetUserId,
      metadata: { revokedCount: result.revokedCount },
      ipAddress: ctx.ipAddress,
    });

    return { revokedCount: result.revokedCount };
  }

  async updateUserCapabilities(
    targetUserId: string,
    capabilities: UserCapabilities[],
    ctx: AdminActionRequestContext,
  ): Promise<AdminUserDetailDto> {
    const uniqueCapabilities = Array.from(new Set(capabilities));
    const updated = await this.deps.repository.updateUserCapabilities({
      targetUserId,
      capabilities: uniqueCapabilities,
      now: new Date(),
    });

    if (!updated) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Usuário não encontrado.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.USER_CAPABILITIES_UPDATED,
      targetType: "user",
      targetId: targetUserId,
      metadata: { capabilities: uniqueCapabilities },
      ipAddress: ctx.ipAddress,
    });

    return this.attachUserProfileImage(updated);
  }

  async listFailures(
    query: AdminFailuresQuery,
  ): Promise<{ items: AdminFailureItemDto[]; pagination: PaginationMeta }> {
    const result = await this.deps.repository.listFailures(query);
    return {
      items: result.items,
      pagination: createPaginationMeta(query, result.total),
    };
  }

  async getFailureById(failureId: string): Promise<AdminFailureItemDto> {
    const failure = await this.deps.repository.findFailureById(failureId);
    if (!failure) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Registro de falha operacional não encontrado.",
      });
    }
    return failure;
  }

  async resolveFailure(
    failureId: string,
    note: string | null | undefined,
    ctx: AdminActionRequestContext,
  ): Promise<AdminFailureItemDto> {
    const normalizedNote = note?.trim() ? note.trim() : null;
    const result = await this.deps.repository.resolveFailure({
      failureId,
      actorUserId: ctx.actorUserId,
      note: normalizedNote,
      now: new Date(),
    });

    if (result.status === "NOT_FOUND") {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Registro de falha operacional não encontrado.",
      });
    }
    if (result.status === "ALREADY_RESOLVED") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Esta falha operacional já está marcada como resolvida.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.FAILURE_RESOLVED,
      targetType: "operational_failure",
      targetId: failureId,
      reason: normalizedNote,
      ipAddress: ctx.ipAddress,
    });

    return result.failure;
  }

  async reopenFailure(
    failureId: string,
    ctx: AdminActionRequestContext,
  ): Promise<AdminFailureItemDto> {
    const result = await this.deps.repository.reopenFailure({ failureId });
    if (result.status === "NOT_FOUND") {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Registro de falha operacional não encontrado.",
      });
    }
    if (result.status === "ALREADY_OPEN") {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Esta falha operacional já está em aberto.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.FAILURE_REOPENED,
      targetType: "operational_failure",
      targetId: failureId,
      ipAddress: ctx.ipAddress,
    });

    return result.failure;
  }

  async listRecurringHealth(
    query: AdminRecurringHealthQuery,
  ): Promise<{ items: AdminRecurringHealthItemDto[]; pagination: PaginationMeta }> {
    const result = await this.deps.repository.listRecurringHealth(query);
    return {
      items: result.items,
      pagination: createPaginationMeta(query, result.total),
    };
  }

  async runRecurringJobNow(
    ctx: AdminActionRequestContext,
  ): Promise<ProcessDueRecurringResult> {
    if (!this.deps.recurringJobLock.tryAcquire()) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este processamento já está em execução. Aguarde a conclusão.",
      });
    }

    try {
      const summary = await this.deps.processDueRecurringService.execute(new Date());
      await this.deps.auditService.record({
        actorUserId: ctx.actorUserId,
        action: AdminAuditAction.JOB_RECURRING_TRIGGERED,
        targetType: "job",
        targetId: "recurring_processing",
        metadata: { ...summary },
        ipAddress: ctx.ipAddress,
      });
      return summary;
    } catch (error) {
      await this.deps.auditService.record({
        actorUserId: ctx.actorUserId,
        action: AdminAuditAction.JOB_RECURRING_TRIGGERED,
        targetType: "job",
        targetId: "recurring_processing",
        metadata: { failed: true },
        ipAddress: ctx.ipAddress,
      });
      throw error;
    } finally {
      this.deps.recurringJobLock.release();
    }
  }

  async runPurgeInactiveJobNow(
    ctx: AdminActionRequestContext,
  ): Promise<PurgeInactiveAccountsSummary> {
    if (!this.deps.purgeJobLock.tryAcquire()) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Este processamento já está em execução. Aguarde a conclusão.",
      });
    }

    try {
      const summary = await this.deps.purgeInactiveAccountsService.purgeExpiredAccounts(new Date());
      await this.deps.auditService.record({
        actorUserId: ctx.actorUserId,
        action: AdminAuditAction.JOB_PURGE_TRIGGERED,
        targetType: "job",
        targetId: "purge_inactive_accounts",
        metadata: { ...summary },
        ipAddress: ctx.ipAddress,
      });
      return summary;
    } catch (error) {
      await this.deps.auditService.record({
        actorUserId: ctx.actorUserId,
        action: AdminAuditAction.JOB_PURGE_TRIGGERED,
        targetType: "job",
        targetId: "purge_inactive_accounts",
        metadata: { failed: true },
        ipAddress: ctx.ipAddress,
      });
      throw error;
    } finally {
      this.deps.purgeJobLock.release();
    }
  }

  async listDefaultCategories(status?: CategoryStatus): Promise<AdminDefaultCategoryDto[]> {
    return this.deps.repository.listDefaultCategories(status);
  }

  async createDefaultCategory(
    input: { name: string; color?: string | null; icon?: string | null },
    ctx: AdminActionRequestContext,
  ): Promise<AdminDefaultCategoryDto> {
    const normalizedName = input.name.trim().toLowerCase();
    if (await this.deps.repository.defaultCategoryNameExists(normalizedName)) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "Já existe uma categoria padrão com este nome.",
      });
    }

    const created = await this.deps.repository.createDefaultCategory({
      id: randomUUID(),
      name: input.name.trim(),
      color: input.color ?? null,
      icon: input.icon ?? null,
      now: new Date(),
    });

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.DEFAULT_CATEGORY_CREATED,
      targetType: "default_category",
      targetId: created.id,
      metadata: { name: created.name, color: created.color, icon: created.icon },
      ipAddress: ctx.ipAddress,
    });

    return created;
  }

  async updateDefaultCategory(
    categoryId: string,
    input: { name?: string; color?: string | null; icon?: string | null },
    ctx: AdminActionRequestContext,
  ): Promise<AdminDefaultCategoryDto> {
    const existing = await this.deps.repository.findDefaultCategoryById(categoryId);
    if (!existing) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Categoria padrão não encontrada.",
      });
    }

    if (input.name !== undefined) {
      const normalizedName = input.name.trim().toLowerCase();
      if (await this.deps.repository.defaultCategoryNameExists(normalizedName, categoryId)) {
        throw new AppError({
          status: 409,
          code: ErrorCode.CONFLICT,
          message: "Já existe uma categoria padrão com este nome.",
        });
      }
    }

    const updated = await this.deps.repository.updateDefaultCategory({
      categoryId,
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      now: new Date(),
    });

    if (!updated) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Categoria padrão não encontrada.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.DEFAULT_CATEGORY_UPDATED,
      targetType: "default_category",
      targetId: updated.id,
      metadata: { name: updated.name, color: updated.color, icon: updated.icon },
      ipAddress: ctx.ipAddress,
    });

    return updated;
  }

  async updateDefaultCategoryStatus(
    categoryId: string,
    status: CategoryStatus,
    ctx: AdminActionRequestContext,
  ): Promise<AdminDefaultCategoryDto> {
    const existing = await this.deps.repository.findDefaultCategoryById(categoryId);
    if (!existing) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Categoria padrão não encontrada.",
      });
    }

    if (existing.status === status) {
      throw new AppError({
        status: 409,
        code: ErrorCode.CONFLICT,
        message: "A categoria padrão já está com este status.",
      });
    }

    const updated = await this.deps.repository.updateDefaultCategoryStatus({
      categoryId,
      status,
      now: new Date(),
    });

    if (!updated) {
      throw new AppError({
        status: 404,
        code: ErrorCode.NOT_FOUND,
        message: "Categoria padrão não encontrada.",
      });
    }

    await this.deps.auditService.record({
      actorUserId: ctx.actorUserId,
      action: AdminAuditAction.DEFAULT_CATEGORY_STATUS_CHANGED,
      targetType: "default_category",
      targetId: updated.id,
      metadata: { previousStatus: existing.status, newStatus: updated.status },
      ipAddress: ctx.ipAddress,
    });

    return updated;
  }

  async listAuditLogs(
    query: AdminAuditLogsQuery,
  ): Promise<{ items: AdminAuditLogDto[]; pagination: PaginationMeta }> {
    const result = await this.deps.repository.listAuditLogs(query);
    return {
      items: result.items,
      pagination: createPaginationMeta(query, result.total),
    };
  }
}
