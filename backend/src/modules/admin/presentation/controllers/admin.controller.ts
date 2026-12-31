import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import {
  sendCreated,
  sendSuccess,
} from "../../../../shared/presentation/http/success-response.js";
import type { AdminActionRequestContext } from "../../application/dto/admin.dto.js";
import type { AdminService } from "../../application/services/admin.service.js";
import {
  adminCategoryIdParamSchema,
  adminCreateInviteSchema,
  adminFailureIdParamSchema,
  adminInviteIdParamSchema,
  adminUserIdParamSchema,
  createDefaultCategorySchema,
  deactivateUserByAdminSchema,
  listAdminAuditLogsQuerySchema,
  listAdminFailuresQuerySchema,
  listAdminInvitesQuerySchema,
  listAdminRecurringHealthQuerySchema,
  listAdminUsersQuerySchema,
  listDefaultCategoriesQuerySchema,
  parseAdminDateFilter,
  resolveFailureSchema,
  updateDefaultCategorySchema,
  updateDefaultCategoryStatusSchema,
  updateInviteOnlySettingSchema,
  updateUserCapabilitiesSchema,
} from "../schemas/admin.schemas.js";

function validationError(message: string, cause: unknown): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    cause,
  });
}

function getActionContext(request: Request): AdminActionRequestContext {
  const actorUserId = request.auth?.userId;
  if (!actorUserId) {
    throw new AppError({
      status: 401,
      code: ErrorCode.UNAUTHORIZED,
      message: "Autenticação obrigatória.",
    });
  }
  return {
    actorUserId,
    ipAddress: request.ip ?? null,
  };
}

function parseDateRange(
  dateFromRaw: string | undefined,
  dateToRaw: string | undefined,
): { dateFrom?: Date; dateTo?: Date } {
  const dateFrom = parseAdminDateFilter(dateFromRaw, "start");
  const dateTo = parseAdminDateFilter(dateToRaw, "end");
  if (dateFrom && dateTo && dateFrom.getTime() > dateTo.getTime()) {
    throw new AppError({
      status: 400,
      code: ErrorCode.VALIDATION_ERROR,
      message: "A data inicial não pode ser posterior à data final.",
    });
  }
  return {
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };
}

export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  async getOverview(_request: Request, response: Response): Promise<void> {
    sendSuccess(response, await this.adminService.getOverview());
  }

  async getSettings(_request: Request, response: Response): Promise<void> {
    sendSuccess(response, await this.adminService.getSettings());
  }

  async updateInviteOnlySetting(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = updateInviteOnlySettingSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados de configuração inválidos.", parsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.updateInviteOnlySetting(parsed.data.enabled, ctx),
    );
  }

  async listInvites(request: Request, response: Response): Promise<void> {
    const parsed = listAdminInvitesQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de convites inválidos.", parsed.error);
    }
    const pagination = parsePagination({
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    const result = await this.adminService.listInvites({
      ...pagination,
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
    });
    sendSuccess(response, result.items, result.pagination);
  }

  async createInvite(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminCreateInviteSchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados para criação de convite inválidos.", parsed.error);
    }
    const created = await this.adminService.createInvite(parsed.data.email, ctx);
    sendCreated(response, created);
  }

  async resendInvite(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminInviteIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de convite inválido.", parsed.error);
    }
    const created = await this.adminService.resendInvite(parsed.data.inviteId, ctx);
    sendCreated(response, created);
  }

  async revokeInvite(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminInviteIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de convite inválido.", parsed.error);
    }
    sendSuccess(response, await this.adminService.revokeInvite(parsed.data.inviteId, ctx));
  }

  async listUsers(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = listAdminUsersQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de usuários inválidos.", parsed.error);
    }
    const pagination = parsePagination({
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    const result = await this.adminService.listUsers({
      ...pagination,
      excludeUserId: ctx.actorUserId,
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.deactivatedByType !== undefined
        ? { deactivatedByType: parsed.data.deactivatedByType }
        : {}),
      ...(parsed.data.capability !== undefined
        ? { capability: parsed.data.capability }
        : {}),
    });
    sendSuccess(response, result.items, result.pagination);
  }

  async getUserDetail(request: Request, response: Response): Promise<void> {
    const parsed = adminUserIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de usuário inválido.", parsed.error);
    }
    sendSuccess(response, await this.adminService.getUserDetail(parsed.data.userId));
  }

  async deactivateUser(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const paramsParsed = adminUserIdParamSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      throw validationError("Parâmetro de usuário inválido.", paramsParsed.error);
    }
    const bodyParsed = deactivateUserByAdminSchema.safeParse(request.body ?? {});
    if (!bodyParsed.success) {
      throw validationError("Dados de desativação inválidos.", bodyParsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.deactivateUser(
        paramsParsed.data.userId,
        bodyParsed.data.reason,
        ctx,
      ),
    );
  }

  async reactivateUser(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminUserIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de usuário inválido.", parsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.reactivateUser(parsed.data.userId, ctx),
    );
  }

  async revokeUserSessions(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminUserIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de usuário inválido.", parsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.revokeUserSessions(parsed.data.userId, ctx),
    );
  }

  async updateUserCapabilities(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const paramsParsed = adminUserIdParamSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      throw validationError("Parâmetro de usuário inválido.", paramsParsed.error);
    }
    const bodyParsed = updateUserCapabilitiesSchema.safeParse(request.body);
    if (!bodyParsed.success) {
      throw validationError("Capacidades informadas são inválidas.", bodyParsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.updateUserCapabilities(
        paramsParsed.data.userId,
        bodyParsed.data.capabilities,
        ctx,
      ),
    );
  }

  async listFailures(request: Request, response: Response): Promise<void> {
    const parsed = listAdminFailuresQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de falhas operacionais inválidos.", parsed.error);
    }
    const pagination = parsePagination({
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    const range = parseDateRange(parsed.data.dateFrom, parsed.data.dateTo);
    const result = await this.adminService.listFailures({
      ...pagination,
      ...(parsed.data.source !== undefined ? { source: parsed.data.source } : {}),
      ...(parsed.data.severity !== undefined ? { severity: parsed.data.severity } : {}),
      ...(parsed.data.resolved !== undefined ? { resolved: parsed.data.resolved } : {}),
      ...(parsed.data.userId !== undefined ? { userId: parsed.data.userId } : {}),
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
      ...range,
    });
    sendSuccess(response, result.items, result.pagination);
  }

  async getFailureById(request: Request, response: Response): Promise<void> {
    const parsed = adminFailureIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de falha operacional inválido.", parsed.error);
    }
    sendSuccess(response, await this.adminService.getFailureById(parsed.data.failureId));
  }

  async resolveFailure(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const paramsParsed = adminFailureIdParamSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      throw validationError("Parâmetro de falha operacional inválido.", paramsParsed.error);
    }
    const bodyParsed = resolveFailureSchema.safeParse(request.body ?? {});
    if (!bodyParsed.success) {
      throw validationError("Dados de resolução inválidos.", bodyParsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.resolveFailure(
        paramsParsed.data.failureId,
        bodyParsed.data.note,
        ctx,
      ),
    );
  }

  async reopenFailure(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = adminFailureIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      throw validationError("Parâmetro de falha operacional inválido.", parsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.reopenFailure(parsed.data.failureId, ctx),
    );
  }

  async listRecurringHealth(request: Request, response: Response): Promise<void> {
    const parsed = listAdminRecurringHealthQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de saúde de recorrências inválidos.", parsed.error);
    }
    const pagination = parsePagination({
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    const onlyFailing = parsed.data.onlyFailing !== "false";
    const result = await this.adminService.listRecurringHealth({
      ...pagination,
      onlyFailing,
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
    });
    sendSuccess(response, result.items, result.pagination);
  }

  async runRecurringJobNow(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    sendSuccess(response, await this.adminService.runRecurringJobNow(ctx));
  }

  async runPurgeInactiveJobNow(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    sendSuccess(response, await this.adminService.runPurgeInactiveJobNow(ctx));
  }

  async listDefaultCategories(request: Request, response: Response): Promise<void> {
    const parsed = listDefaultCategoriesQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de categorias padrão inválidos.", parsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.listDefaultCategories(parsed.data.status),
    );
  }

  async createDefaultCategory(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const parsed = createDefaultCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      throw validationError("Dados da categoria padrão inválidos.", parsed.error);
    }
    const created = await this.adminService.createDefaultCategory(
      {
        name: parsed.data.name,
        ...(parsed.data.color !== undefined ? { color: parsed.data.color } : {}),
        ...(parsed.data.icon !== undefined ? { icon: parsed.data.icon } : {}),
      },
      ctx,
    );
    sendCreated(response, created);
  }

  async updateDefaultCategory(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const paramsParsed = adminCategoryIdParamSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      throw validationError("Parâmetro de categoria inválido.", paramsParsed.error);
    }
    const bodyParsed = updateDefaultCategorySchema.safeParse(request.body);
    if (!bodyParsed.success) {
      throw validationError("Dados da categoria padrão inválidos.", bodyParsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.updateDefaultCategory(
        paramsParsed.data.categoryId,
        {
          ...(bodyParsed.data.name !== undefined ? { name: bodyParsed.data.name } : {}),
          ...(bodyParsed.data.color !== undefined ? { color: bodyParsed.data.color } : {}),
          ...(bodyParsed.data.icon !== undefined ? { icon: bodyParsed.data.icon } : {}),
        },
        ctx,
      ),
    );
  }

  async updateDefaultCategoryStatus(request: Request, response: Response): Promise<void> {
    const ctx = getActionContext(request);
    const paramsParsed = adminCategoryIdParamSchema.safeParse(request.params);
    if (!paramsParsed.success) {
      throw validationError("Parâmetro de categoria inválido.", paramsParsed.error);
    }
    const bodyParsed = updateDefaultCategoryStatusSchema.safeParse(request.body);
    if (!bodyParsed.success) {
      throw validationError("Status da categoria padrão inválido.", bodyParsed.error);
    }
    sendSuccess(
      response,
      await this.adminService.updateDefaultCategoryStatus(
        paramsParsed.data.categoryId,
        bodyParsed.data.status,
        ctx,
      ),
    );
  }

  async listAuditLogs(request: Request, response: Response): Promise<void> {
    const parsed = listAdminAuditLogsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      throw validationError("Filtros de auditoria administrativa inválidos.", parsed.error);
    }
    const pagination = parsePagination({
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    const range = parseDateRange(parsed.data.dateFrom, parsed.data.dateTo);
    const result = await this.adminService.listAuditLogs({
      ...pagination,
      ...(parsed.data.action !== undefined ? { action: parsed.data.action } : {}),
      ...(parsed.data.targetType ? { targetType: parsed.data.targetType } : {}),
      ...(parsed.data.actorUserId !== undefined
        ? { actorUserId: parsed.data.actorUserId }
        : {}),
      ...range,
    });
    sendSuccess(response, result.items, result.pagination);
  }
}
