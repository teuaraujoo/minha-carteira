import { updateNotificationPreferencesSchema } from "../../../../modules/notifications/presentation/schemas/notification.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
  noContentResponse,
  paginationQueryParams,
  queryParam,
  schemaRef,
  standardErrorResponses,
  successResponse,
  uuidPathParam,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const notificationsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/notifications": {
    get: {
      operationId: "listNotifications",
      tags: ["Notificações"],
      summary: "Lista notificações in-app e contagem de não lidas",
      description:
        "Avalia sob demanda gatilhos baseados em data (com cooldown de 5 minutos) e retorna as notificações paginadas do usuário autenticado (incluindo RECURRING_TRANSACTION_GENERATED).",
      security: authSecurity,
      parameters: [
        ...paginationQueryParams(),
        queryParam(
          "unreadOnly",
          { type: "string", enum: ["true", "false"] },
          "Quando 'true', retorna apenas notificações não lidas.",
        ),
      ],
      responses: {
        200: successResponse(
          "Notificações listadas com sucesso.",
          {
            type: "object",
            required: ["items", "unreadCount"],
            properties: {
              items: {
                type: "array",
                items: schemaRef("Notification"),
              },
              unreadCount: { type: "integer", minimum: 0 },
            },
          },
          schemaRef("PaginationMeta"),
        ),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/notifications/read-all": {
    post: {
      operationId: "markAllNotificationsAsRead",
      tags: ["Notificações"],
      summary: "Marca todas as notificações não lidas como lidas",
      security: authAndCsrfSecurity,
      responses: {
        200: successResponse("Notificações marcadas como lidas.", {
          type: "object",
          required: ["updatedCount"],
          properties: {
            updatedCount: { type: "integer", minimum: 0 },
          },
        }),
        ...standardErrorResponses([401, 403]),
      },
    },
  },
  "/api/v1/notifications/preferences": {
    get: {
      operationId: "getNotificationPreferences",
      tags: ["Notificações"],
      summary: "Consulta as preferências de notificação por categoria",
      security: authSecurity,
      responses: {
        200: successResponse(
          "Preferências retornadas com sucesso.",
          schemaRef("NotificationPreferences"),
        ),
        ...standardErrorResponses([401]),
      },
    },
    patch: {
      operationId: "updateNotificationPreferences",
      tags: ["Notificações"],
      summary: "Atualiza preferências de notificação por categoria",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        updateNotificationPreferencesSchema,
        "Preferências de categoria a atualizar.",
      ),
      responses: {
        200: successResponse(
          "Preferências atualizadas com sucesso.",
          schemaRef("NotificationPreferences"),
        ),
        ...standardErrorResponses([400, 401, 403]),
      },
    },
  },
  "/api/v1/notifications/{notificationId}/read": {
    patch: {
      operationId: "markNotificationAsRead",
      tags: ["Notificações"],
      summary: "Marca uma notificação específica como lida",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("notificationId", "UUID da notificação.")],
      responses: {
        200: successResponse(
          "Notificação marcada como lida.",
          schemaRef("Notification"),
        ),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/notifications/{notificationId}": {
    delete: {
      operationId: "deleteNotification",
      tags: ["Notificações"],
      summary: "Exclui definitivamente uma notificação do usuário",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("notificationId", "UUID da notificação.")],
      responses: {
        204: noContentResponse("Notificação excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
};
