import {
  createAccountSchema,
  getAccountDetailQuerySchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from "../../../../modules/accounts/presentation/schemas/accounts.schemas.js";
import {
  authAndCsrfSecurity,
  authSecurity,
  jsonRequestBody,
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

export const accountsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/accounts": {
    post: {
      operationId: "createAccount",
      tags: ["Contas"],
      summary: "Cria uma conta financeira",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createAccountSchema, "Dados da nova conta financeira."),
      responses: {
        201: successResponse("Conta criada com sucesso.", schemaRef("Account")),
        ...standardErrorResponses([400, 401, 403]),
      },
    },
    get: {
      operationId: "listAccounts",
      tags: ["Contas"],
      summary: "Lista contas financeiras do usuário",
      security: authSecurity,
      parameters: [
        ...paginationQueryParams(),
        ...zodObjectToQueryParams(listAccountsQuerySchema, {
          status: "Filtro por status (ACTIVE, INACTIVE ou ALL).",
          type: "Filtro por tipo da conta.",
          search: "Busca textual pelo nome da conta.",
        }),
      ],
      responses: {
        200: paginatedResponse("Contas listadas com sucesso.", schemaRef("Account")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/accounts/{accountId}": {
    get: {
      operationId: "getAccountById",
      tags: ["Contas"],
      summary: "Obtém detalhes e resumo mensal de uma conta",
      security: authSecurity,
      parameters: [
        uuidPathParam("accountId", "UUID da conta financeira."),
        ...zodObjectToQueryParams(getAccountDetailQuerySchema, {
          month: "Competência mensal opcional no formato YYYY-MM.",
        }),
      ],
      responses: {
        200: successResponse("Detalhes da conta retornados.", schemaRef("Account")),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    patch: {
      operationId: "updateAccount",
      tags: ["Contas"],
      summary: "Atualiza dados de uma conta financeira",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("accountId", "UUID da conta financeira.")],
      requestBody: jsonRequestBody(updateAccountSchema, "Campos de atualização da conta."),
      responses: {
        200: successResponse("Conta atualizada com sucesso.", schemaRef("Account")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
    delete: {
      operationId: "deleteAccount",
      tags: ["Contas"],
      summary: "Remove logicamente uma conta financeira",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("accountId", "UUID da conta financeira.")],
      responses: {
        204: noContentResponse("Conta excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/accounts/{accountId}/deactivate": {
    patch: {
      operationId: "deactivateAccount",
      tags: ["Contas"],
      summary: "Desativa uma conta financeira",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("accountId", "UUID da conta financeira.")],
      responses: {
        200: successResponse("Conta desativada com sucesso.", schemaRef("Account")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/accounts/{accountId}/reactivate": {
    patch: {
      operationId: "reactivateAccount",
      tags: ["Contas"],
      summary: "Reativa uma conta financeira desativada",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("accountId", "UUID da conta financeira.")],
      responses: {
        200: successResponse("Conta reativada com sucesso.", schemaRef("Account")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
