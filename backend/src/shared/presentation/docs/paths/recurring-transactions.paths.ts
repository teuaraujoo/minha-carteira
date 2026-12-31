import {
  createRecurringTransactionSchema,
  listRecurringTransactionsQuerySchema,
  updateRecurringTransactionSchema,
} from "../../../../modules/recurring-transactions/presentation/schemas/recurring-transactions.schemas.js";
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

export const recurringTransactionsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/recurring-transactions": {
    get: {
      operationId: "listRecurringTransactions",
      tags: ["Transações Recorrentes"],
      summary: "Lista regras de transações recorrentes",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listRecurringTransactionsQuerySchema, {
          status: "Filtra por status da recorrência.",
          frequency: "Filtra por frequência de recorrência.",
          type: "Filtra por tipo (INCOME, EXPENSE ou TRANSFER).",
          accountId: "Filtra por UUID da conta (origem ou destino em transferências).",
          categoryId: "Filtra por UUID da categoria.",
          search: "Busca textual pela descrição.",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse(
          "Transações recorrentes listadas com sucesso.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401]),
      },
    },
    post: {
      operationId: "createRecurringTransaction",
      tags: ["Transações Recorrentes"],
      summary: "Cria uma regra de transação recorrente",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(
        createRecurringTransactionSchema,
        "Dados da nova transação recorrente.",
      ),
      responses: {
        201: successResponse(
          "Transação recorrente criada com sucesso.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/recurring-transactions/{recurringId}": {
    get: {
      operationId: "getRecurringTransactionById",
      tags: ["Transações Recorrentes"],
      summary: "Obtém detalhes de uma transação recorrente",
      security: authSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      responses: {
        200: successResponse(
          "Transação recorrente encontrada.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    patch: {
      operationId: "updateRecurringTransaction",
      tags: ["Transações Recorrentes"],
      summary: "Atualiza uma transação recorrente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      requestBody: jsonRequestBody(
        updateRecurringTransactionSchema,
        "Campos de atualização da transação recorrente.",
      ),
      responses: {
        200: successResponse(
          "Transação recorrente atualizada com sucesso.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
    delete: {
      operationId: "deleteRecurringTransaction",
      tags: ["Transações Recorrentes"],
      summary: "Exclui logicamente uma transação recorrente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      responses: {
        204: noContentResponse("Transação recorrente excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/recurring-transactions/{recurringId}/deactivate": {
    patch: {
      operationId: "deactivateRecurringTransaction",
      tags: ["Transações Recorrentes"],
      summary: "Desativa uma transação recorrente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      responses: {
        200: successResponse(
          "Transação recorrente desativada com sucesso.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/recurring-transactions/{recurringId}/reactivate": {
    patch: {
      operationId: "reactivateRecurringTransaction",
      tags: ["Transações Recorrentes"],
      summary: "Reativa uma transação recorrente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      responses: {
        200: successResponse(
          "Transação recorrente reativada com sucesso.",
          schemaRef("RecurringTransaction"),
        ),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/recurring-transactions/{recurringId}/process-now": {
    post: {
      operationId: "processRecurringTransactionNow",
      tags: ["Transações Recorrentes"],
      summary: "Processa manualmente a próxima ocorrência ativa da recorrência",
      description:
        "Gera imediatamente a transação já confirmada referente a nextRunDate, atualiza o saldo da conta e avança a agenda (ou encerra como CLOSED ao atingir endDate).",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("recurringId", "UUID da transação recorrente.")],
      responses: {
        201: successResponse(
          "Ocorrência recorrente processada manualmente com sucesso.",
          schemaRef("ProcessRecurringTransactionNowResult"),
        ),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
