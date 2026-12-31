import {
  createTransactionSchema,
  listTransactionsQuerySchema,
} from "../../../../modules/transactions/presentation/schemas/transactions.schemas.js";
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

export const transactionsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/transactions": {
    post: {
      operationId: "createTransaction",
      tags: ["Transações"],
      summary: "Cria uma transação financeira",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createTransactionSchema, "Dados da nova transação."),
      responses: {
        201: successResponse("Transação criada com sucesso.", schemaRef("Transaction")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
    get: {
      operationId: "listTransactions",
      tags: ["Transações"],
      summary: "Lista transações financeiras com filtros, paginação e vínculo de recorrência",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listTransactionsQuerySchema, {
          status: "Filtra por status da transação.",
          type: "Filtra por tipo (INCOME, EXPENSE ou TRANSFER).",
          accountId: "Filtra por UUID da conta (origem ou destino em transferências).",
          categoryId: "Filtra por UUID da categoria.",
          dateFrom: "Data inicial (YYYY-MM-DD).",
          dateTo: "Data final (YYYY-MM-DD).",
          search: "Busca textual pela descrição.",
          sortBy: "Campo de ordenação.",
          sortOrder: "Direção de ordenação (asc ou desc).",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Transações listadas com sucesso.", schemaRef("Transaction")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/transactions/{transactionId}/deletion-impact": {
    get: {
      operationId: "getTransactionDeletionImpact",
      tags: ["Transações"],
      summary: "Verifica impacto e bloqueios antes de excluir uma transação",
      description:
        "Informa se a transação possui vínculo com contribuição de meta ou grupo e se a exclusão causará estorno ou bloqueio.",
      security: authSecurity,
      parameters: [uuidPathParam("transactionId", "UUID da transação.")],
      responses: {
        200: successResponse("Impacto de exclusão retornado.", {
          type: "object",
          properties: {
            transactionId: { type: "string", format: "uuid" },
            canDelete: { type: "boolean" },
            blockReason: { type: ["string", "null"] },
            goalImpact: { type: ["object", "null"] },
            groupImpact: { type: ["object", "null"] },
          },
        }),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
  },
  "/api/v1/transactions/{transactionId}": {
    get: {
      operationId: "getTransactionById",
      tags: ["Transações"],
      summary: "Obtém detalhes de uma transação",
      security: authSecurity,
      parameters: [uuidPathParam("transactionId", "UUID da transação.")],
      responses: {
        200: successResponse("Transação encontrada.", schemaRef("Transaction")),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    delete: {
      operationId: "deleteTransaction",
      tags: ["Transações"],
      summary: "Exclui logicamente uma transação e estorna vínculos ativos",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("transactionId", "UUID da transação.")],
      responses: {
        204: noContentResponse("Transação excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/transactions/{transactionId}/confirm": {
    patch: {
      operationId: "confirmTransaction",
      tags: ["Transações"],
      summary: "Confirma uma transação pendente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("transactionId", "UUID da transação.")],
      responses: {
        200: successResponse("Transação confirmada com sucesso.", schemaRef("Transaction")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
