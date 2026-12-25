import type { Request, Response } from "express";
import { AppError, ErrorCode } from "../../../../shared/presentation/http/app-error.js";
import { parsePagination } from "../../../../shared/presentation/http/pagination.js";
import { sendNoContent, sendSuccess } from "../../../../shared/presentation/http/success-response.js";
import type { NotificationsService } from "../../application/services/notifications.service.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  updateNotificationPreferencesSchema,
} from "../schemas/notification.schemas.js";

type AuthenticatedRequest = Request & {
  auth?: { userId: string; sessionId: string };
};

export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  list = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const pagination = parsePagination({
      page: request.query.page,
      pageSize: request.query.pageSize,
    });

    const parsedQuery = listNotificationsQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      throw validationError("Parâmetros de consulta de notificações inválidos.", parsedQuery.error);
    }

    const result = await this.notificationsService.listNotifications({
      userId,
      ...(parsedQuery.data.unreadOnly !== undefined
        ? { unreadOnly: parsedQuery.data.unreadOnly === "true" }
        : {}),
      page: pagination.page,
      pageSize: pagination.pageSize,
      offset: pagination.offset,
    });

    sendSuccess(response, result.data, result.meta);
  };

  markAsRead = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const notificationId = parseNotificationIdParam(request);
    const updated = await this.notificationsService.markAsRead({ userId, notificationId });
    sendSuccess(response, updated);
  };

  markAllAsRead = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const result = await this.notificationsService.markAllAsRead(userId);
    sendSuccess(response, result);
  };

  remove = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const notificationId = parseNotificationIdParam(request);
    await this.notificationsService.deleteNotification({ userId, notificationId });
    sendNoContent(response);
  };

  getPreferences = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const preferences = await this.notificationsService.getPreferences(userId);
    sendSuccess(response, preferences);
  };

  updatePreferences = async (request: Request, response: Response): Promise<void> => {
    const userId = requireUserId(request);
    const parsedBody = updateNotificationPreferencesSchema.safeParse(request.body);
    if (!parsedBody.success) {
      throw validationError(
        "Dados de atualização das preferências de notificação inválidos.",
        parsedBody.error,
      );
    }

    const patch = {
      ...(parsedBody.data.socialEnabled !== undefined
        ? { socialEnabled: parsedBody.data.socialEnabled }
        : {}),
      ...(parsedBody.data.goalsGroupsEnabled !== undefined
        ? { goalsGroupsEnabled: parsedBody.data.goalsGroupsEnabled }
        : {}),
      ...(parsedBody.data.financeEnabled !== undefined
        ? { financeEnabled: parsedBody.data.financeEnabled }
        : {}),
      ...(parsedBody.data.securityEnabled !== undefined
        ? { securityEnabled: parsedBody.data.securityEnabled }
        : {}),
      ...(parsedBody.data.soundEnabled !== undefined
        ? { soundEnabled: parsedBody.data.soundEnabled }
        : {}),
    };

    const updated = await this.notificationsService.updatePreferences(userId, patch);
    sendSuccess(response, updated);
  };
}

function requireUserId(request: Request): string {
  const userId = (request as AuthenticatedRequest).auth?.userId;
  if (!userId) {
    throw new AppError({
      status: 401,
      code: ErrorCode.UNAUTHORIZED,
      message: "Autenticação necessária.",
    });
  }
  return userId;
}

function parseNotificationIdParam(request: Request): string {
  const parsed = notificationIdParamSchema.safeParse(request.params);
  if (!parsed.success) {
    throw validationError("Identificador da notificação inválido.", parsed.error);
  }
  return parsed.data.notificationId;
}

function validationError(message: string, error: { flatten: () => unknown }): AppError {
  return new AppError({
    status: 400,
    code: ErrorCode.VALIDATION_ERROR,
    message,
    details: error.flatten(),
  });
}
