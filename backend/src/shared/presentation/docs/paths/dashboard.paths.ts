import { dashboardQuerySchema } from "../../../../modules/dashboard/presentation/schemas/dashboard.schemas.js";
import {
  authSecurity,
  schemaRef,
  standardErrorResponses,
  successResponse,
  zodObjectToQueryParams,
} from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const dashboardPaths: Record<string, OpenApiPathItem> = {
  "/api/v1/dashboard": {
    get: {
      operationId: "getDashboardOverview",
      tags: ["Dashboard"],
      summary: "Retorna visão consolidada do dashboard financeiro",
      description:
        "Orquestra saldo consolidado (excluindo contas de investimento), saldo em investimentos, fluxo de caixa mensal (restrito a INCOME e EXPENSE, isolando transferências internas), orçamentos, pendentes e transações recentes (com rastreabilidade de recorrência e conta de destino em transferências).",
      security: authSecurity,
      parameters: zodObjectToQueryParams(dashboardQuerySchema, {
        competence: "Competência alvo no formato YYYY-MM (padrão: mês atual).",
        months: "Quantidade de meses na série histórica de fluxo de caixa (3 a 12, padrão: 6).",
      }),
      responses: {
        200: successResponse("Dashboard consolidado retornado com sucesso.", schemaRef("Dashboard")),
        ...standardErrorResponses([400, 401]),
      },
    },
  },
};
