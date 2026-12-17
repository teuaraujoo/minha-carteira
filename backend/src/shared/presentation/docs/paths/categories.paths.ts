import {
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from "../../../../modules/categories/presentation/schemas/categories.schemas.js";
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

export const categoriesPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/categories": {
    get: {
      operationId: "listCategories",
      tags: ["Categorias"],
      summary: "Lista categorias de receitas e despesas",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listCategoriesQuerySchema, {
          type: "Filtra por tipo da categoria (INCOME ou EXPENSE).",
          status: "Filtra por status (ACTIVE, INACTIVE ou ALL).",
          search: "Busca textual pelo nome da categoria.",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Categorias listadas com sucesso.", schemaRef("Category")),
        ...standardErrorResponses([400, 401]),
      },
    },
    post: {
      operationId: "createCategory",
      tags: ["Categorias"],
      summary: "Cria uma nova categoria",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createCategorySchema, "Dados da categoria."),
      responses: {
        201: successResponse("Categoria criada com sucesso.", schemaRef("Category")),
        ...standardErrorResponses([400, 401, 403, 409]),
      },
    },
  },
  "/api/v1/categories/{categoryId}/deletion-impact": {
    get: {
      operationId: "getCategoryDeletionImpact",
      tags: ["Categorias"],
      summary: "Consulta impacto antes de excluir uma categoria",
      security: authSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      responses: {
        200: successResponse("Resumo de impacto retornado.", {
          type: "object",
          properties: {
            categoryId: { type: "string", format: "uuid" },
            linkedTransactionsCount: { type: "integer" },
            linkedBudgetsCount: { type: "integer" },
          },
        }),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
  },
  "/api/v1/categories/{categoryId}": {
    get: {
      operationId: "getCategoryById",
      tags: ["Categorias"],
      summary: "Obtém detalhes de uma categoria",
      security: authSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      responses: {
        200: successResponse("Categoria encontrada.", schemaRef("Category")),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    patch: {
      operationId: "updateCategory",
      tags: ["Categorias"],
      summary: "Atualiza uma categoria existente",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      requestBody: jsonRequestBody(updateCategorySchema, "Campos para atualização da categoria."),
      responses: {
        200: successResponse("Categoria atualizada com sucesso.", schemaRef("Category")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
    delete: {
      operationId: "deleteCategory",
      tags: ["Categorias"],
      summary: "Exclui logicamente uma categoria",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      responses: {
        204: noContentResponse("Categoria excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/categories/{categoryId}/deactivate": {
    patch: {
      operationId: "deactivateCategory",
      tags: ["Categorias"],
      summary: "Desativa uma categoria",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      responses: {
        200: successResponse("Categoria desativada com sucesso.", schemaRef("Category")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
  "/api/v1/categories/{categoryId}/reactivate": {
    patch: {
      operationId: "reactivateCategory",
      tags: ["Categorias"],
      summary: "Reativa uma categoria desativada",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("categoryId", "UUID da categoria.")],
      responses: {
        200: successResponse("Categoria reativada com sucesso.", schemaRef("Category")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
