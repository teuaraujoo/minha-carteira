import { z } from "zod";
import type {
  OpenApiMediaType,
  OpenApiParameter,
  OpenApiRequestBody,
  OpenApiResponse,
  OpenApiSchemaObject,
  OpenApiSecurityRequirement,
} from "./openapi-types.js";

const DEFAULT_ERROR_DESCRIPTIONS: Record<number, string> = {
  400: "Erro de validação nos dados ou parâmetros informados.",
  401: "Autenticação ausente, inválida ou expirada.",
  403: "Acesso negado ou token CSRF inválido.",
  404: "Recurso solicitado não encontrado.",
  409: "Conflito com o estado atual ou duplicidade do recurso.",
  413: "Arquivo enviado excede o tamanho máximo permitido.",
  429: "Limite de requisições excedido temporariamente.",
};

/** Converte um schema Zod v4 para JSON Schema compatível com OpenAPI 3.1. */
export function zodToOpenApiSchema(schema: z.ZodType): OpenApiSchemaObject {
  try {
    const raw = z.toJSONSchema(schema, {
      unrepresentable: "any",
      io: "input",
    }) as Record<string, unknown>;

    const { $schema: _ignoredSchemaDialect, ...rest } = raw;
    return rest;
  } catch {
    return { type: "object" };
  }
}

export function schemaRef(name: string): OpenApiSchemaObject {
  return { $ref: `#/components/schemas/${name}` };
}

export function jsonContent(schema: OpenApiSchemaObject): Record<string, OpenApiMediaType> {
  return {
    "application/json": { schema },
  };
}

export function jsonRequestBody(
  schema: z.ZodType | OpenApiSchemaObject,
  description: string,
  required = true,
): OpenApiRequestBody {
  const openApiSchema =
    schema instanceof z.ZodType ? zodToOpenApiSchema(schema) : schema;

  return {
    required,
    description,
    content: jsonContent(openApiSchema),
  };
}

export function successEnvelope(
  dataSchema: OpenApiSchemaObject,
  metaSchema?: OpenApiSchemaObject,
): OpenApiSchemaObject {
  if (!metaSchema) {
    return {
      type: "object",
      required: ["data"],
      properties: {
        data: dataSchema,
      },
    };
  }

  return {
    type: "object",
    required: ["data", "meta"],
    properties: {
      data: dataSchema,
      meta: metaSchema,
    },
  };
}

export function paginatedEnvelope(itemSchema: OpenApiSchemaObject): OpenApiSchemaObject {
  return successEnvelope(
    {
      type: "array",
      items: itemSchema,
    },
    schemaRef("PaginationMeta"),
  );
}

export function successResponse(
  description: string,
  dataSchema: OpenApiSchemaObject,
  metaSchema?: OpenApiSchemaObject,
): OpenApiResponse {
  return {
    description,
    content: jsonContent(successEnvelope(dataSchema, metaSchema)),
  };
}

export function paginatedResponse(
  description: string,
  itemSchema: OpenApiSchemaObject,
): OpenApiResponse {
  return {
    description,
    content: jsonContent(paginatedEnvelope(itemSchema)),
  };
}

export function noContentResponse(description = "Operação concluída sem conteúdo no corpo."): OpenApiResponse {
  return { description };
}

export function errorResponse(status: number, description?: string): OpenApiResponse {
  return {
    description: description ?? DEFAULT_ERROR_DESCRIPTIONS[status] ?? "Erro na requisição.",
    content: jsonContent(schemaRef("ErrorResponse")),
  };
}

export function standardErrorResponses(
  statuses: ReadonlyArray<400 | 401 | 403 | 404 | 409 | 413 | 429>,
): Record<string, OpenApiResponse> {
  const responses: Record<string, OpenApiResponse> = {};
  for (const status of statuses) {
    responses[String(status)] = errorResponse(status);
  }
  return responses;
}

export function uuidPathParam(name: string, description: string): OpenApiParameter {
  return {
    name,
    in: "path",
    required: true,
    description,
    schema: {
      type: "string",
      format: "uuid",
    },
  };
}

export function queryParam(
  name: string,
  schema: OpenApiSchemaObject,
  description: string,
  required = false,
): OpenApiParameter {
  return {
    name,
    in: "query",
    required,
    description,
    schema,
  };
}

export function paginationQueryParams(): OpenApiParameter[] {
  return [
    queryParam("page", { type: "integer", minimum: 1, default: 1 }, "Número da página (>= 1)."),
    queryParam(
      "pageSize",
      { type: "integer", minimum: 1, maximum: 100, default: 20 },
      "Quantidade de itens por página (1 a 100).",
    ),
  ];
}

/** Extrai parâmetros `in: "query"` a partir de um objeto JSON Schema gerado do Zod. */
export function zodObjectToQueryParams(
  schema: z.ZodType,
  descriptions: Record<string, string> = {},
): OpenApiParameter[] {
  const converted = zodToOpenApiSchema(schema);
  const properties = (converted.properties ?? {}) as Record<string, OpenApiSchemaObject>;
  const requiredSet = new Set(
    Array.isArray(converted.required) ? (converted.required as string[]) : [],
  );

  return Object.entries(properties).map(([name, propSchema]) => {
    const normalizedSchema = normalizeQueryPropertySchema(propSchema);
    const param: OpenApiParameter = {
      name,
      in: "query",
      required: requiredSet.has(name),
      schema: normalizedSchema,
    };
    const description = descriptions[name];
    if (description) {
      param.description = description;
    }
    return param;
  });
}

/** Mescla parâmetros de query removendo duplicidades por nome (prioridade ao último). */
export function mergeQueryParams(...groups: OpenApiParameter[][]): OpenApiParameter[] {
  const byName = new Map<string, OpenApiParameter>();
  for (const group of groups) {
    for (const param of group) {
      byName.set(param.name, param);
    }
  }
  return Array.from(byName.values());
}

function normalizeQueryPropertySchema(propSchema: OpenApiSchemaObject): OpenApiSchemaObject {
  // Evita expor `anyOf: [{ ... }, { type: "null" }]` complexo em parâmetros de query simples
  if (Object.keys(propSchema).length === 0) {
    return { type: "string" };
  }
  return propSchema;
}

export const publicSecurity: OpenApiSecurityRequirement[] = [];
export const csrfSecurity: OpenApiSecurityRequirement[] = [{ csrfHeader: [] }];
export const authSecurity: OpenApiSecurityRequirement[] = [{ cookieAuth: [] }];
export const authAndCsrfSecurity: OpenApiSecurityRequirement[] = [
  { cookieAuth: [], csrfHeader: [] },
];
