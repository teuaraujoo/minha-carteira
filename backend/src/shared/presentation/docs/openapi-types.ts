export type OpenApiSchemaObject = Record<string, unknown>;

export interface OpenApiTag {
  name: string;
  description: string;
}

export interface OpenApiServer {
  url: string;
  description: string;
}

export interface OpenApiExternalDocs {
  description: string;
  url: string;
}

export interface OpenApiMediaType {
  schema: OpenApiSchemaObject;
}

export interface OpenApiRequestBody {
  required?: boolean | undefined;
  description?: string | undefined;
  content: Record<string, OpenApiMediaType>;
}

export interface OpenApiResponse {
  description: string;
  content?: Record<string, OpenApiMediaType> | undefined;
}

export interface OpenApiParameter {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required?: boolean | undefined;
  description?: string | undefined;
  schema: OpenApiSchemaObject;
}

export type OpenApiSecurityRequirement = Record<string, string[]>;

export interface OpenApiOperation {
  operationId: string;
  tags: string[];
  summary: string;
  description?: string | undefined;
  security?: OpenApiSecurityRequirement[] | undefined;
  parameters?: OpenApiParameter[] | undefined;
  requestBody?: OpenApiRequestBody | undefined;
  responses: Record<string, OpenApiResponse>;
}

export type OpenApiHttpMethod = "get" | "post" | "put" | "patch" | "delete";

export type OpenApiPathItem = Partial<Record<OpenApiHttpMethod, OpenApiOperation>>;

export interface OpenApiSecurityScheme {
  type: "apiKey" | "http";
  in?: "cookie" | "header" | "query" | undefined;
  name?: string | undefined;
  scheme?: string | undefined;
  description?: string | undefined;
}

export interface OpenApiComponents {
  securitySchemes: Record<string, OpenApiSecurityScheme>;
  schemas: Record<string, OpenApiSchemaObject>;
}

export interface OpenApiDocument {
  openapi: "3.1.0";
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers?: OpenApiServer[] | undefined;
  tags: OpenApiTag[];
  paths: Record<string, OpenApiPathItem>;
  components: OpenApiComponents;
}
