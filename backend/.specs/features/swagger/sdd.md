# SDD — Integração Swagger / OpenAPI 3.1 no Backend

## 1. Dependências
Em `backend/package.json` (via `yarn add` após aprovação explícita do usuário):
- Produção/runtime: `swagger-ui-express`
- Dev: `@types/swagger-ui-express`

Sem bibliotecas terceiras extras de Zod-to-OpenAPI: o backend já utiliza `zod@^4.5.4`, que possui `z.toJSONSchema(schema, { unrepresentable: "any" })` nativo, compatível diretamente com JSON Schema 2020-12 / OpenAPI 3.1.

## 2. Arquitetura Modular da Documentação
Criar pasta `backend/src/shared/presentation/docs/`:
- `openapi-types.ts` — tipagem mínima do documento OpenAPI 3.1 (`OpenApiDocument`, `PathItem`, `Operation`, `ResponseObject`, etc.).
- `openapi-helpers.ts` — helpers reutilizáveis:
  - `zodToOpenApiSchema(schema)` (usa `z.toJSONSchema` do Zod v4 removendo `$schema` raiz para embutir em OpenAPI 3.1 com fallback seguro).
  - `successEnvelope(dataSchema, metaSchema?)` (`{ data, meta? }`).
  - `paginatedEnvelope(itemSchema, extraMetaProps?)`.
  - `standardErrorResponses(codes)` (`400`, `401`, `403`, `404`, `409`, `429`, `500` apontando para `#/components/schemas/ErrorResponse`).
  - `authSecurity` (`[{ cookieAuth: [] }]`) e `csrfSecurity` (`[{ cookieAuth: [], csrfHeader: [] }]`).
- `paths/` — um arquivo enxuto por módulo, espelhando exatamente as rotas reais de cada `*.routes.ts`:
  - `system.paths.ts` (`/health`)
  - `auth.paths.ts` (14 rotas)
  - `users.paths.ts` (5 rotas, incluindo `multipart/form-data` para `POST /api/v1/users/me/profile-image`)
  - `accounts.paths.ts` (7 rotas)
  - `categories.paths.ts` (8 rotas)
  - `transactions.paths.ts` (6 rotas)
  - `recurring-transactions.paths.ts` (7 rotas)
  - `budgets.paths.ts` (6 rotas)
  - `dashboard.paths.ts` (1 rota)
  - `goals.paths.ts` (7 rotas)
  - `friendships.paths.ts` (10 rotas)
  - `groups.paths.ts` (12 rotas)
- `openapi-document.ts` — monta e exporta `buildOpenApiDocument()` unificando info, tags, `servers`, `components.securitySchemes` (lendo o nome real do cookie de `AUTH_COOKIE_NAMES.access` e `AUTH_COOKIE_NAMES.csrf`), `components.schemas` globais (`ErrorResponse`, `PaginationMeta`, etc.) e todos os `paths`.
- `swagger.routes.ts` — exporta:
  - `isSwaggerEnabledForEnvironment(nodeEnv?: string): boolean` → retorna `true` **somente** quando `nodeEnv === "development" || nodeEnv === "staging"`.
  - `createSwaggerRouter()` → monta `GET /openapi.json` (com `Cache-Control: no-store`) e `swaggerUi.serve` + `swaggerUi.setup(...)` em `/`, com CSP dedicado apenas para `/api/docs` e `swaggerOptions` (`withCredentials: true`, `persistAuthorization: true`).

## 3. Integração em `app.ts` e `compositon-root.ts`
- `CreateAppOptions`: adicionar `enableSwagger?: boolean`.
- `createApp(options)`:
  - Resolver `const swaggerEnabled = options.enableSwagger ?? isSwaggerEnabledForEnvironment(process.env.NODE_ENV);`.
  - Quando `swaggerEnabled === true`, registrar `app.use("/api/docs", createSwaggerRouter())` **antes** do `notFoundHandler`.
  - Quando `swaggerEnabled === false` (sempre em `production`), não registrar nenhuma rota de documentação (requisições caem no `notFoundHandler` → `404`).
- `createCompositionRoot()`: passar `enableSwagger: isSwaggerEnabledForEnvironment(process.env.NODE_ENV)` explicitamente (garantindo que em `production` nunca seja ativado).
- Também ajustar CORS/CSP apenas para `/api/docs` sem enfraquecer `helmet()` nas demais rotas da API.

## 4. Testes Automatizados
Criar `backend/test/docs/swagger.routes.test.ts`:
- Verifica `isSwaggerEnabledForEnvironment`: `true` apenas para `"development"` e `"staging"`; `false` para `"production"`, `"test"`, `""`, `undefined`.
- Verifica que em `createApp({ ..., enableSwagger: true })`:
  - `GET /api/docs/openapi.json` retorna `200`, `Content-Type: application/json`, `Cache-Control: no-store`, `openapi: "3.1.0"`, todas as 12 tags e **todas as 84 operações** esperadas.
  - `GET /api/docs/` retorna `200` com HTML do Swagger UI.
- Verifica que em `createApp({ ..., enableSwagger: false })` (e com `NODE_ENV=production`):
  - `GET /api/docs` e `GET /api/docs/openapi.json` retornam `404`.
- Verifica que `/health` e `/api/v1/*` continuam recebendo o `Content-Security-Policy` restritivo padrão do Helmet.
