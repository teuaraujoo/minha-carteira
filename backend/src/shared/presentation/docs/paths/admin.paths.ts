import {
  adminCreateInviteSchema,
  createDefaultCategorySchema,
  deactivateUserByAdminSchema,
  listAdminAuditLogsQuerySchema,
  listAdminFailuresQuerySchema,
  listAdminInvitesQuerySchema,
  listAdminRecurringHealthQuerySchema,
  listAdminUsersQuerySchema,
  listDefaultCategoriesQuerySchema,
  resolveFailureSchema,
  updateDefaultCategorySchema,
  updateDefaultCategoryStatusSchema,
  updateInviteOnlySettingSchema,
  updateUserCapabilitiesSchema,
} from "../../../../modules/admin/presentation/schemas/admin.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
  mergeQueryParams,
  paginatedResponse,
  paginationQueryParams,
  schemaRef,
  standardErrorResponses,
  successResponse,
  uuidPathParam,
  zodObjectToQueryParams,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

const inviteParam = uuidPathParam("inviteId", "Identificador UUID do convite de acesso.");
const userParam = uuidPathParam("userId", "Identificador UUID do usuário.");
const failureParam = uuidPathParam("failureId", "Identificador UUID da falha operacional.");
const categoryParam = uuidPathParam("categoryId", "Identificador UUID da categoria padrão.");

export const adminPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/admin/overview": {
    get: {
      operationId: "getAdminOverview",
      tags: ["Admin"],
      summary: "Resumo operacional da plataforma (Admin)",
      description:
        "Retorna contadores agregados de usuários, acesso por convite, falhas abertas, recorrências e categorias padrão sem expor saldos financeiros.",
      security: authSecurity,
      responses: {
        200: successResponse("Métricas administrativas retornadas.", schemaRef("AdminOverview")),
        ...standardErrorResponses([401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/settings": {
    get: {
      operationId: "getAdminSettings",
      tags: ["Admin"],
      summary: "Consulta configurações globais de acesso (Admin)",
      security: authSecurity,
      responses: {
        200: successResponse("Configurações retornadas.", schemaRef("AdminSettings")),
        ...standardErrorResponses([401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/settings/invite-only": {
    patch: {
      operationId: "updateAdminInviteOnlySetting",
      tags: ["Admin"],
      summary: "Ativa ou desativa o modo somente convidados (Admin)",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        updateInviteOnlySettingSchema,
        "Estado desejado para invite_only_enabled.",
      ),
      responses: {
        200: successResponse("Configuração atualizada.", schemaRef("AdminSettings")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/invites": {
    get: {
      operationId: "listAdminInvites",
      tags: ["Admin"],
      summary: "Lista convites de acesso paginados (Admin)",
      security: authSecurity,
      parameters: mergeQueryParams(
        paginationQueryParams(),
        zodObjectToQueryParams(listAdminInvitesQuerySchema, {
          status: "Filtra por status (PENDING, USED, REVOKED, EXPIRED).",
          search: "Filtra por trecho do e-mail convidado.",
        }),
      ),
      responses: {
        200: paginatedResponse("Convites listados com sucesso.", schemaRef("AdminInvite")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
    post: {
      operationId: "createAdminInvite",
      tags: ["Admin"],
      summary: "Cria e envia novo convite de acesso (Admin)",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(adminCreateInviteSchema, "E-mail do convidado."),
      responses: {
        201: successResponse("Convite criado e enviado.", schemaRef("AdminCreatedInvite")),
        ...standardErrorResponses([400, 401, 403, 409, 429]),
      },
    },
  },
  "/api/v1/admin/invites/{inviteId}/resend": {
    post: {
      operationId: "resendAdminInvite",
      tags: ["Admin"],
      summary: "Reenvia convite de acesso com novo prazo de 24h (Admin)",
      security: authAndCsrfSecurity,
      parameters: [inviteParam],
      responses: {
        201: successResponse("Convite reenviado.", schemaRef("AdminCreatedInvite")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/invites/{inviteId}/revoke": {
    post: {
      operationId: "revokeAdminInvite",
      tags: ["Admin"],
      summary: "Revoga um convite pendente (Admin)",
      security: authAndCsrfSecurity,
      parameters: [inviteParam],
      responses: {
        200: successResponse("Convite revogado.", schemaRef("AdminInvite")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/users": {
    get: {
      operationId: "listAdminUsers",
      tags: ["Admin"],
      summary: "Lista usuários para gestão operacional (Admin)",
      security: authSecurity,
      parameters: mergeQueryParams(
        paginationQueryParams(),
        zodObjectToQueryParams(listAdminUsersQuerySchema, {
          search: "Busca por nome, e-mail ou username.",
          status: "Filtra por status (ACTIVE ou INACTIVE).",
          role: "Filtra por papel (USER ou ADMIN).",
          deactivatedByType: "Filtra por origem de desativação (SELF ou ADMIN).",
          capability: "Filtra por capacidade habilitada.",
        }),
      ),
      responses: {
        200: paginatedResponse("Usuários listados com sucesso.", schemaRef("AdminUserListItem")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/users/{userId}": {
    get: {
      operationId: "getAdminUserDetail",
      tags: ["Admin"],
      summary: "Detalha perfil operacional do usuário sem expor valores financeiros (Admin)",
      security: authSecurity,
      parameters: [userParam],
      responses: {
        200: successResponse("Detalhes operacionais do usuário.", schemaRef("AdminUserDetail")),
        ...standardErrorResponses([400, 401, 403, 404, 429]),
      },
    },
  },
  "/api/v1/admin/users/{userId}/deactivate": {
    post: {
      operationId: "adminDeactivateUser",
      tags: ["Admin"],
      summary: "Suspende usuário por ação administrativa e revoga sessões (Admin)",
      security: authAndCsrfSecurity,
      parameters: [userParam],
      requestBody: jsonRequestBody(deactivateUserByAdminSchema, "Motivo opcional da suspensão.", false),
      responses: {
        200: successResponse("Usuário suspenso com sucesso.", schemaRef("AdminUserDetail")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/users/{userId}/reactivate": {
    post: {
      operationId: "adminReactivateUser",
      tags: ["Admin"],
      summary: "Reativa usuário desativado ou suspenso (Admin)",
      security: authAndCsrfSecurity,
      parameters: [userParam],
      responses: {
        200: successResponse("Usuário reativado com sucesso.", schemaRef("AdminUserDetail")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/users/{userId}/revoke-sessions": {
    post: {
      operationId: "revokeUserSessionsByAdmin",
      tags: ["Admin"],
      summary: "Revoga todas as sessões ativas de um usuário (Admin)",
      security: authAndCsrfSecurity,
      parameters: [userParam],
      responses: {
        200: successResponse("Sessões revogadas.", {
          type: "object",
          required: ["revokedCount"],
          properties: { revokedCount: { type: "integer", minimum: 0 } },
        }),
        ...standardErrorResponses([400, 401, 403, 404, 429]),
      },
    },
  },
  "/api/v1/admin/users/{userId}/capabilities": {
    patch: {
      operationId: "updateUserCapabilitiesByAdmin",
      tags: ["Admin"],
      summary: "Atualiza capabilities concedidas ao usuário (Admin)",
      security: authAndCsrfSecurity,
      parameters: [userParam],
      requestBody: jsonRequestBody(updateUserCapabilitiesSchema, "Lista completa de capabilities."),
      responses: {
        200: successResponse("Capacidades atualizadas.", schemaRef("AdminUserDetail")),
        ...standardErrorResponses([400, 401, 403, 404, 429]),
      },
    },
  },
  "/api/v1/admin/failures": {
    get: {
      operationId: "listAdminFailures",
      tags: ["Admin"],
      summary: "Lista falhas operacionais registradas na plataforma (Admin)",
      security: authSecurity,
      parameters: mergeQueryParams(
        paginationQueryParams(),
        zodObjectToQueryParams(listAdminFailuresQuerySchema, {
          source: "Origem da falha (EMAIL, NOTIFICATION, RECURRING_PROCESSING, ACCOUNT_PURGE).",
          severity: "Severidade (WARNING ou ERROR).",
          resolved: "Estado de resolução (open, resolved, all).",
          userId: "Filtra por UUID do usuário relacionado.",
          search: "Busca por operação, código, mensagem ou usuário.",
          dateFrom: "Data inicial (ISO 8601 ou YYYY-MM-DD).",
          dateTo: "Data final (ISO 8601 ou YYYY-MM-DD).",
        }),
      ),
      responses: {
        200: paginatedResponse("Falhas listadas.", schemaRef("AdminOperationalFailure")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/failures/{failureId}": {
    get: {
      operationId: "getAdminFailureById",
      tags: ["Admin"],
      summary: "Detalha uma falha operacional específica (Admin)",
      security: authSecurity,
      parameters: [failureParam],
      responses: {
        200: successResponse("Detalhes da falha.", schemaRef("AdminOperationalFailure")),
        ...standardErrorResponses([400, 401, 403, 404, 429]),
      },
    },
  },
  "/api/v1/admin/failures/{failureId}/resolve": {
    patch: {
      operationId: "resolveAdminFailure",
      tags: ["Admin"],
      summary: "Marca uma falha operacional como resolvida (Admin)",
      security: authAndCsrfSecurity,
      parameters: [failureParam],
      requestBody: jsonRequestBody(resolveFailureSchema, "Nota opcional de resolução.", false),
      responses: {
        200: successResponse("Falha marcada como resolvida.", schemaRef("AdminOperationalFailure")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/failures/{failureId}/reopen": {
    patch: {
      operationId: "reopenAdminFailure",
      tags: ["Admin"],
      summary: "Reabre uma falha operacional resolvida (Admin)",
      security: authAndCsrfSecurity,
      parameters: [failureParam],
      responses: {
        200: successResponse("Falha reaberta.", schemaRef("AdminOperationalFailure")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/recurring-health": {
    get: {
      operationId: "listAdminRecurringHealth",
      tags: ["Admin"],
      summary: "Lista saúde operacional das recorrências (Admin)",
      security: authSecurity,
      parameters: mergeQueryParams(
        paginationQueryParams(),
        zodObjectToQueryParams(listAdminRecurringHealthQuerySchema, {
          onlyFailing: "Quando true (padrão), lista apenas regras com falha registrada.",
          search: "Busca por nome da regra ou dados do dono.",
        }),
      ),
      responses: {
        200: paginatedResponse(
          "Saúde das recorrências listada.",
          schemaRef("AdminRecurringHealth"),
        ),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
  "/api/v1/admin/jobs/recurring/run": {
    post: {
      operationId: "runAdminRecurringJob",
      tags: ["Admin"],
      summary: "Dispara manualmente o processamento de recorrências vencidas (Admin)",
      security: authAndCsrfSecurity,
      responses: {
        200: successResponse("Resumo da execução do lote.", {
          type: "object",
          required: ["referenceDate", "rulesScanned", "rulesProcessed", "transactionsCreated", "rulesFailed"],
          properties: {
            referenceDate: { type: "string" },
            batchesProcessed: { type: "integer" },
            rulesScanned: { type: "integer" },
            rulesProcessed: { type: "integer" },
            transactionsCreated: { type: "integer" },
            rulesClosed: { type: "integer" },
            rulesSkippedLocked: { type: "integer" },
            rulesSkippedInactiveEntity: { type: "integer" },
            rulesFailed: { type: "integer" },
          },
        }),
        ...standardErrorResponses([401, 403, 409, 429]),
      },
    },
  },
  "/api/v1/admin/jobs/purge-inactive/run": {
    post: {
      operationId: "runAdminPurgeInactiveJob",
      tags: ["Admin"],
      summary: "Dispara manualmente o expurgo de contas inativas elegíveis (Admin)",
      security: authAndCsrfSecurity,
      responses: {
        200: successResponse("Resumo do expurgo executado.", {
          type: "object",
          required: ["cutoffDate", "processedCount", "deletedCount", "deferredCount", "failedCount"],
          properties: {
            cutoffDate: { type: "string" },
            processedCount: { type: "integer" },
            deletedCount: { type: "integer" },
            deferredCount: { type: "integer" },
            failedCount: { type: "integer" },
            transferredGroupsCount: { type: "integer" },
            emailFailedCount: { type: "integer" },
          },
        }),
        ...standardErrorResponses([401, 403, 409, 429]),
      },
    },
  },
  "/api/v1/admin/default-categories": {
    get: {
      operationId: "listAdminDefaultCategories",
      tags: ["Admin"],
      summary: "Lista categorias padrão do sistema (Admin)",
      security: authSecurity,
      parameters: zodObjectToQueryParams(listDefaultCategoriesQuerySchema, {
        status: "Filtra por ACTIVE ou INACTIVE.",
      }),
      responses: {
        200: successResponse("Categorias padrão listadas.", {
          type: "array",
          items: schemaRef("AdminDefaultCategory"),
        }),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
    post: {
      operationId: "createAdminDefaultCategory",
      tags: ["Admin"],
      summary: "Cria nova categoria padrão do sistema (Admin)",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createDefaultCategorySchema, "Dados da categoria padrão."),
      responses: {
        201: successResponse("Categoria padrão criada.", schemaRef("AdminDefaultCategory")),
        ...standardErrorResponses([400, 401, 403, 409, 429]),
      },
    },
  },
  "/api/v1/admin/default-categories/{categoryId}": {
    patch: {
      operationId: "updateAdminDefaultCategory",
      tags: ["Admin"],
      summary: "Edita nome, cor ou ícone de categoria padrão (Admin)",
      security: authAndCsrfSecurity,
      parameters: [categoryParam],
      requestBody: jsonRequestBody(updateDefaultCategorySchema, "Campos para atualização."),
      responses: {
        200: successResponse("Categoria padrão atualizada.", schemaRef("AdminDefaultCategory")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/default-categories/{categoryId}/status": {
    patch: {
      operationId: "updateAdminDefaultCategoryStatus",
      tags: ["Admin"],
      summary: "Ativa ou inativa uma categoria padrão (Admin)",
      security: authAndCsrfSecurity,
      parameters: [categoryParam],
      requestBody: jsonRequestBody(updateDefaultCategoryStatusSchema, "Novo status."),
      responses: {
        200: successResponse("Status atualizado.", schemaRef("AdminDefaultCategory")),
        ...standardErrorResponses([400, 401, 403, 404, 409, 429]),
      },
    },
  },
  "/api/v1/admin/audit-logs": {
    get: {
      operationId: "listAdminAuditLogs",
      tags: ["Admin"],
      summary: "Consulta trilha de auditoria administrativa (Admin)",
      security: authSecurity,
      parameters: mergeQueryParams(
        paginationQueryParams(),
        zodObjectToQueryParams(listAdminAuditLogsQuerySchema, {
          action: "Filtra pelo tipo de ação administrativa.",
          targetType: "Filtra pelo tipo de entidade alvo.",
          actorUserId: "Filtra pelo administrador executor.",
          dateFrom: "Data inicial (ISO 8601 ou YYYY-MM-DD).",
          dateTo: "Data final (ISO 8601 ou YYYY-MM-DD).",
        }),
      ),
      responses: {
        200: paginatedResponse("Logs de auditoria listados.", schemaRef("AdminAuditLog")),
        ...standardErrorResponses([400, 401, 403, 429]),
      },
    },
  },
};
