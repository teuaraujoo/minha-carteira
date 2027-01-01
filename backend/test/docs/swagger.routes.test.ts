import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { Router } from "express";
import type { Express } from "express";
import { createApp } from "../../src/app/app.js";
import { AUTH_COOKIE_NAMES } from "../../src/modules/auth/presentation/security/auth-cookies.js";
import { noopLogger } from "../../src/shared/application/logging/app-logger.js";
import { isSwaggerEnabledForEnvironment } from "../../src/shared/presentation/docs/swagger.routes.js";
import type {
  OpenApiDocument,
  OpenApiHttpMethod,
  OpenApiOperation,
} from "../../src/shared/presentation/docs/openapi-types.js";

const HTTP_METHODS: OpenApiHttpMethod[] = ["get", "post", "put", "patch", "delete"];

async function withServer(app: Express, run: (url: string) => Promise<void>): Promise<void> {
  const server: Server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const { port } = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

function buildTestApp(enableSwagger?: boolean): Express {
  return createApp({
    logger: noopLogger,
    authRouter: Router(),
    usersRouter: Router(),
    allowedOrigins: ["http://localhost:3000"],
    ...(enableSwagger !== undefined ? { enableSwagger } : {}),
  });
}

function collectOperations(doc: OpenApiDocument): OpenApiOperation[] {
  const operations: OpenApiOperation[] = [];
  for (const pathItem of Object.values(doc.paths)) {
    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (op) {
        operations.push(op);
      }
    }
  }
  return operations;
}

function collectSchemaRefs(node: unknown, found: string[] = []): string[] {
  if (!node || typeof node !== "object") {
    return found;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectSchemaRefs(item, found);
    }
    return found;
  }
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === "$ref" && typeof value === "string") {
      found.push(value);
    } else {
      collectSchemaRefs(value, found);
    }
  }
  return found;
}

test("isSwaggerEnabledForEnvironment permite apenas development e staging", () => {
  assert.equal(isSwaggerEnabledForEnvironment("development"), true);
  assert.equal(isSwaggerEnabledForEnvironment("staging"), true);
  assert.equal(isSwaggerEnabledForEnvironment("production"), false);
  assert.equal(isSwaggerEnabledForEnvironment("test"), false);
  assert.equal(isSwaggerEnabledForEnvironment(""), false);
  assert.equal(isSwaggerEnabledForEnvironment(undefined), false);
  assert.equal(isSwaggerEnabledForEnvironment("PRODUCTION"), false);
});

test("GET /api/docs/openapi.json expõe documento OpenAPI 3.1 completo com todas as 123 rotas e Cache-Control: no-store", async () => {
  await withServer(buildTestApp(true), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/docs/openapi.json`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/i);
    assert.equal(response.headers.get("cache-control"), "no-store");

    const rawBody = await response.text();
    const document = JSON.parse(rawBody) as OpenApiDocument;

    assert.equal(document.openapi, "3.1.0");
    assert.equal(document.tags.length, 14);

    const expectedTagNames = [
      "Sistema",
      "Autenticação",
      "Usuários",
      "Contas",
      "Categorias",
      "Transações",
      "Transações Recorrentes",
      "Orçamentos",
      "Dashboard",
      "Metas",
      "Amizades",
      "Grupos",
      "Notificações",
      "Admin",
    ];
    assert.deepEqual(
      document.tags.map((tag) => tag.name),
      expectedTagNames,
    );

    const operations = collectOperations(document);
    assert.equal(operations.length, 123, `Esperado 123 operações OpenAPI, obtido ${operations.length}`);
    assert.ok(document.paths["/api/v1/auth/access-policy"]?.get);

    const operationIds = operations.map((op) => op.operationId);
    assert.equal(
      new Set(operationIds).size,
      operationIds.length,
      "Todos os operationId devem ser únicos",
    );

    // Verifica integridade de todas as referências $ref em components.schemas
    const schemaNames = new Set(Object.keys(document.components.schemas));
    for (const ref of collectSchemaRefs(document.paths)) {
      assert.match(ref, /^#\/components\/schemas\/[A-Za-z0-9_]+$/);
      const targetName = ref.replace("#/components/schemas/", "");
      assert.equal(schemaNames.has(targetName), true, `Schema referenciado ausente: ${ref}`);
    }

    // Verifica securitySchemes com nomes reais de cookies e header CSRF
    assert.equal(document.components.securitySchemes.cookieAuth?.name, AUTH_COOKIE_NAMES.access);
    assert.equal(document.components.securitySchemes.csrfHeader?.name, "x-csrf-token");

    // Verifica upload multipart/form-data na rota de foto de perfil
    const profileImagePost = document.paths["/api/v1/users/me/profile-image"]?.post;
    assert.ok(profileImagePost?.requestBody?.content["multipart/form-data"]);
    assert.ok(document.paths["/api/v1/users/me/onboarding"]?.get);
    assert.ok(document.paths["/api/v1/users/me/onboarding"]?.patch);

    // Verifica paridade de schemas Zod convertidos (ex.: createGoalSchema e dashboardQuerySchema)
    const createGoalBody =
      document.paths["/api/v1/goals"]?.post?.requestBody?.content["application/json"]?.schema;
    assert.ok(createGoalBody && typeof createGoalBody === "object");
    const createGoalProps = (createGoalBody as Record<string, unknown>).properties as Record<
      string,
      unknown
    >;
    assert.ok(createGoalProps.name);
    assert.ok(createGoalProps.targetAmount);
    assert.ok(createGoalProps.targetDate);

    const dashboardParams = document.paths["/api/v1/dashboard"]?.get?.parameters ?? [];
    assert.deepEqual(
      dashboardParams.map((param) => param.name).sort(),
      ["competence", "months"],
    );

    assert.ok(document.paths["/api/v1/transactions/{transactionId}/deletion-impact"]?.get);
    assert.ok(document.paths["/api/v1/goals/{goalId}/contributions/{contributionId}/reverse"]?.post);
    assert.ok(document.paths["/api/v1/auth/invites"]?.post);
    assert.ok(document.paths["/api/v1/auth/oauth/google/start"]?.get);
    assert.ok(document.paths["/api/v1/auth/oauth/google/callback"]?.get);
    assert.ok(document.paths["/api/v1/recurring-transactions/{recurringId}/process-now"]?.post);
    assert.ok(document.paths["/api/v1/admin/overview"]?.get);
    assert.ok(document.paths["/api/v1/admin/jobs/recurring/run"]?.post);
    assert.ok(document.paths["/api/v1/admin/default-categories/{categoryId}/status"]?.patch);

    // Garante que nenhum nome de variável sensível vaze no documento
    assert.equal(rawBody.includes("DATABASE_URL"), false);
    assert.equal(rawBody.includes("JWT_SECRET"), false);
  });
});

test("GET /api/docs/ e swagger-ui-init.js servem Swagger UI funcional com CSP isolado e Try it out com CSRF", async () => {
  await withServer(buildTestApp(true), async (baseUrl) => {
    const docsResponse = await fetch(`${baseUrl}/api/docs/`);
    assert.equal(docsResponse.status, 200);
    assert.match(docsResponse.headers.get("content-type") ?? "", /text\/html/i);

    const docsCsp = docsResponse.headers.get("content-security-policy") ?? "";
    assert.match(docsCsp, /script-src[^;]*'unsafe-inline'/);
    assert.match(docsCsp, /style-src[^;]*'unsafe-inline'/);
    assert.match(docsCsp, /img-src[^;]*data:/);

    const html = await docsResponse.text();
    assert.match(html, /swagger-ui/i);
    assert.match(html, /Minha Carteira API/i);

    const initJsResponse = await fetch(`${baseUrl}/api/docs/swagger-ui-init.js`);
    assert.equal(initJsResponse.status, 200);
    const initJs = await initJsResponse.text();
    assert.match(initJs, /\/api\/docs\/openapi\.json/);
    assert.match(initJs, /withCredentials/);
    assert.match(initJs, /persistAuthorization/);
    assert.match(initJs, /requestInterceptor/);
    assert.match(initJs, /x-csrf-token/);
    assert.ok(initJs.includes(AUTH_COOKIE_NAMES.csrf));

    // Garante que /health mantém o script-src estrito padrão do Helmet (sem unsafe-inline)
    const healthResponse = await fetch(`${baseUrl}/health`);
    assert.equal(healthResponse.status, 200);
    const healthBody = (await healthResponse.json()) as { status: string };
    assert.equal(healthBody.status, "ok");

    const healthCsp = healthResponse.headers.get("content-security-policy") ?? "";
    assert.ok(healthCsp.length > 0);
    assert.doesNotMatch(healthCsp, /script-src[^;]*'unsafe-inline'/);
  });
});

test("GET /api/docs e /api/docs/openapi.json retornam 404 quando enableSwagger é false", async () => {
  await withServer(buildTestApp(false), async (baseUrl) => {
    const docsResponse = await fetch(`${baseUrl}/api/docs`);
    const docsSlashResponse = await fetch(`${baseUrl}/api/docs/`);
    const specResponse = await fetch(`${baseUrl}/api/docs/openapi.json`);

    assert.equal(docsResponse.status, 404);
    assert.equal(docsSlashResponse.status, 404);
    assert.equal(specResponse.status, 404);
  });
});

test("createApp respeita NODE_ENV automaticamente: bloqueia em production (404) e habilita em staging (200)", async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  t.after(() => {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  process.env.NODE_ENV = "production";
  await withServer(buildTestApp(), async (baseUrl) => {
    const docsResponse = await fetch(`${baseUrl}/api/docs/`);
    const specResponse = await fetch(`${baseUrl}/api/docs/openapi.json`);
    assert.equal(docsResponse.status, 404);
    assert.equal(specResponse.status, 404);
  });

  process.env.NODE_ENV = "staging";
  await withServer(buildTestApp(), async (baseUrl) => {
    const specResponse = await fetch(`${baseUrl}/api/docs/openapi.json`);
    assert.equal(specResponse.status, 200);
  });
});
