import {
  copyPreviousMonthBudgetsSchema,
  createBudgetSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
} from "../../../../modules/budgets/presentation/schemas/budgets.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
  mergeQueryParams,
  noContentResponse,
  paginatedResponse,
  paginationQueryParams,
  schemaRef,
  standardErrorResponses,
  successResponse,
  uuidPathParam,
  zodObjectToQueryParams,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const budgetsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/budgets": {
    get: {
      operationId: "listBudgets",
      tags: ["Orçamentos"],
      summary: "Lista orçamentos mensais com consumo calculado",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listBudgetsQuerySchema, {
          year: "Ano da competência (ex.: 2026).",
          month: "Mês da competência (1 a 12).",
          alertStatus: "Filtra por status de alerta (ON_TRACK, WARNING, EXCEEDED ou ALL).",
          search: "Busca textual pelo nome da categoria.",
          sortBy: "Campo de ordenação.",
          sortOrder: "Direção da ordenação (asc ou desc).",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Orçamentos listados com sucesso.", schemaRef("Budget")),
        ...standardErrorResponses([400, 401]),
      },
    },
    post: {
      operationId: "createBudget",
      tags: ["Orçamentos"],
      summary: "Cria um orçamento para categoria e competência",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createBudgetSchema, "Dados do novo orçamento."),
      responses: {
        201: successResponse("Orçamento criado com sucesso.", schemaRef("Budget")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/budgets/copy-previous": {
    post: {
      operationId: "copyPreviousMonthBudgets",
      tags: ["Orçamentos"],
      summary: "Copia orçamentos do mês anterior para a competência informada",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        copyPreviousMonthBudgetsSchema,
        "Competência de destino para cópia dos orçamentos.",
      ),
      responses: {
        200: successResponse("Cópia concluída.", {
          type: "object",
          properties: {
            copiedCount: { type: "integer" },
            skippedCount: { type: "integer" },
            budgets: {
              type: "array",
              items: schemaRef("Budget"),
            },
          },
        }),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/budgets/{budgetId}": {
    get: {
      operationId: "getBudgetById",
      tags: ["Orçamentos"],
      summary: "Obtém detalhes de um orçamento",
      security: authSecurity,
      parameters: [uuidPathParam("budgetId", "UUID do orçamento.")],
      responses: {
        200: successResponse("Orçamento encontrado.", schemaRef("Budget")),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    patch: {
      operationId: "updateBudget",
      tags: ["Orçamentos"],
      summary: "Atualiza limite, observação ou repetição mensal de um orçamento",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("budgetId", "UUID do orçamento.")],
      requestBody: jsonRequestBody(updateBudgetSchema, "Campos de atualização do orçamento."),
      responses: {
        200: successResponse("Orçamento atualizado com sucesso.", schemaRef("Budget")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
    delete: {
      operationId: "deleteBudget",
      tags: ["Orçamentos"],
      summary: "Remove logicamente um orçamento",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("budgetId", "UUID do orçamento.")],
      responses: {
        204: noContentResponse("Orçamento excluído com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
};
