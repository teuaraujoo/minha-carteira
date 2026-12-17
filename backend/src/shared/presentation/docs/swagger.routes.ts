import { Router } from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { AUTH_COOKIE_NAMES } from "../../../modules/auth/presentation/security/auth-cookies.js";
import { buildOpenApiDocument } from "./openapi-document.js";

const SWAGGER_ENABLED_ENVIRONMENTS = new Set(["development", "staging"]);
const OPENAPI_JSON_URL = "/api/docs/openapi.json";

/** Verifica se o Swagger UI e o documento OpenAPI devem ser expostos no ambiente informado. */
export function isSwaggerEnabledForEnvironment(nodeEnv?: string): boolean {
  if (!nodeEnv) {
    return false;
  }
  return SWAGGER_ENABLED_ENVIRONMENTS.has(nodeEnv);
}

function buildCsrfRequestInterceptor(csrfCookieName: string): (request: unknown) => unknown {
  // Serializada pelo swagger-ui-express para execução no navegador sem depender de variáveis de escopo externo.
  const escapedCookieName = JSON.stringify(csrfCookieName);
  const body = `
    if (!request || typeof request !== "object") return request;
    request.credentials = "include";
    var method = typeof request.method === "string" ? request.method.toUpperCase() : "";
    if (method !== "POST" && method !== "PUT" && method !== "PATCH" && method !== "DELETE") {
      return request;
    }
    var headers = request.headers || (request.headers = {});
    if (headers["x-csrf-token"] || headers["X-CSRF-Token"]) {
      return request;
    }
    if (typeof document === "undefined" || typeof document.cookie !== "string") {
      return request;
    }
    var target = ${escapedCookieName} + "=";
    var cookies = document.cookie.split(";");
    for (var i = 0; i < cookies.length; i++) {
      var rawCookie = cookies[i].trim();
      if (rawCookie.indexOf(target) === 0) {
        var rawValue = rawCookie.slice(target.length);
        try {
          headers["x-csrf-token"] = decodeURIComponent(rawValue);
        } catch (_err) {
          headers["x-csrf-token"] = rawValue;
        }
        break;
      }
    }
    return request;
  `;

  return new Function("request", body) as (request: unknown) => unknown;
}

/** Cria o roteador isolado do Swagger UI e do endpoint /openapi.json. */
export function createSwaggerRouter(): Router {
  const router = Router();
  const openApiDocument = buildOpenApiDocument();
  const defaultCspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();

  // Relaxa CSP exclusivamente dentro de /api/docs para permitir scripts e estilos embutidos do Swagger UI.
  router.use(
    helmet.contentSecurityPolicy({
      directives: {
        ...defaultCspDirectives,
        "script-src": ["'self'", "'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": ["'self'", "data:"],
      },
    }),
  );

  router.get("/openapi.json", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json(openApiDocument);
  });

  const swaggerUiOptions: swaggerUi.SwaggerUiOptions = {
    explorer: false,
    swaggerUrl: OPENAPI_JSON_URL,
    customSiteTitle: "Minha Carteira API — Documentação",
    swaggerOptions: {
      withCredentials: true,
      persistAuthorization: true,
      requestInterceptor: buildCsrfRequestInterceptor(AUTH_COOKIE_NAMES.csrf),
    },
  };

  router.use("/", swaggerUi.serveFiles(undefined, swaggerUiOptions));
  router.get("/", swaggerUi.setup(undefined, swaggerUiOptions));

  return router;
}
