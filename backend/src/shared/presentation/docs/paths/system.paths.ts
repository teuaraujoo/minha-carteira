import { jsonContent, publicSecurity } from "../openapi-helpers.js";
import type { OpenApiPathItem } from "../openapi-types.js";

export const systemPaths: Record<string, OpenApiPathItem> = {
  "/health": {
    get: {
      operationId: "getHealth",
      tags: ["Sistema"],
      summary: "Verifica saúde da API",
      description: "Endpoint público de verificação de disponibilidade do servidor HTTP.",
      security: publicSecurity,
      responses: {
        200: {
          description: "Serviço operacional.",
          content: jsonContent({
            type: "object",
            required: ["status"],
            properties: {
              status: { type: "string", enum: ["ok"] },
            },
          }),
        },
      },
    },
  },
};
