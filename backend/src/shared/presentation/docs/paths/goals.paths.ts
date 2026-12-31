import {
  createGoalContributionSchema,
  createGoalSchema,
  listGoalsQuerySchema,
  updateGoalSchema,
} from "../../../../modules/goals/presentation/schemas/goal.schemas.js";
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

export const goalsPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/goals": {
    post: {
      operationId: "createGoal",
      tags: ["Metas"],
      summary: "Cria uma meta financeira",
      security: authAndCsrfSecurity,
      requestBody: jsonRequestBody(createGoalSchema, "Dados da nova meta financeira."),
      responses: {
        201: successResponse("Meta criada com sucesso.", schemaRef("Goal")),
        ...standardErrorResponses([400, 401, 403]),
      },
    },
    get: {
      operationId: "listGoals",
      tags: ["Metas"],
      summary: "Lista metas financeiras do usuário",
      security: authSecurity,
      parameters: mergeQueryParams(
        zodObjectToQueryParams(listGoalsQuerySchema, {
          status: "Filtra por status da meta.",
        }),
        paginationQueryParams(),
      ),
      responses: {
        200: paginatedResponse("Metas listadas com sucesso.", schemaRef("Goal")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
  "/api/v1/goals/{goalId}": {
    get: {
      operationId: "getGoalById",
      tags: ["Metas"],
      summary: "Obtém detalhes de uma meta financeira",
      security: authSecurity,
      parameters: [uuidPathParam("goalId", "UUID da meta financeira.")],
      responses: {
        200: successResponse("Meta encontrada.", schemaRef("Goal")),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
    patch: {
      operationId: "updateGoal",
      tags: ["Metas"],
      summary: "Atualiza dados de uma meta financeira",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("goalId", "UUID da meta financeira.")],
      requestBody: jsonRequestBody(updateGoalSchema, "Campos de atualização da meta."),
      responses: {
        200: successResponse("Meta atualizada com sucesso.", schemaRef("Goal")),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
    delete: {
      operationId: "deleteGoal",
      tags: ["Metas"],
      summary: "Remove logicamente uma meta financeira",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("goalId", "UUID da meta financeira.")],
      responses: {
        204: noContentResponse("Meta excluída com sucesso."),
        ...standardErrorResponses([400, 401, 403, 404]),
      },
    },
  },
  "/api/v1/goals/{goalId}/contributions": {
    post: {
      operationId: "createGoalContribution",
      tags: ["Metas"],
      summary: "Registra uma contribuição para a meta (EXPENSE, TRANSFER ou RECORD_ONLY)",
      security: authAndCsrfSecurity,
      parameters: [uuidPathParam("goalId", "UUID da meta financeira.")],
      requestBody: jsonRequestBody(
        createGoalContributionSchema,
        "Dados da contribuição híbrida para a meta.",
      ),
      responses: {
        201: successResponse("Contribuição registrada com sucesso.", schemaRef("GoalContribution")),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
    get: {
      operationId: "listGoalContributions",
      tags: ["Metas"],
      summary: "Lista contribuições e estornos de uma meta",
      security: authSecurity,
      parameters: [
        uuidPathParam("goalId", "UUID da meta financeira."),
        ...paginationQueryParams(),
      ],
      responses: {
        200: paginatedResponse(
          "Contribuições da meta listadas com sucesso.",
          schemaRef("GoalContribution"),
        ),
        ...standardErrorResponses([400, 401, 404]),
      },
    },
  },
  "/api/v1/goals/{goalId}/contributions/{contributionId}/reverse": {
    post: {
      operationId: "reverseGoalContribution",
      tags: ["Metas"],
      summary: "Estorna diretamente um aporte registrado apenas em meta (RECORD_ONLY)",
      security: authAndCsrfSecurity,
      parameters: [
        uuidPathParam("goalId", "UUID da meta financeira."),
        uuidPathParam("contributionId", "UUID da contribuição sem transação associada."),
      ],
      responses: {
        200: successResponse("Estorno registrado com sucesso.", {
          type: "object",
          required: ["reversal", "goal"],
          properties: {
            reversal: schemaRef("GoalContribution"),
            goal: schemaRef("Goal"),
          },
        }),
        ...standardErrorResponses([400, 401, 403, 404, 409]),
      },
    },
  },
};
