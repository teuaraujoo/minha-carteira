# Feature: Documentação Interativa da API com Swagger (OpenAPI 3.1)

## Contexto e Motivação
O backend do **Minha Carteira** já possui 11 módulos HTTP ativos (84 rotas ao todo, incluindo `/health`), porém não oferece documentação interativa navegável nem contrato OpenAPI exportável. Conectar o projeto ao Swagger permitirá testar fluxos completos em desenvolvimento e homologação, além de manter o contrato de API acessível para o time e integrações.

## Requisitos Funcionais

### RF-01 — Ativação Estrita por Ambiente
- A documentação Swagger (`GET /api/docs` e `GET /api/docs/openapi.json`) deve ser exposta **exclusivamente** quando `NODE_ENV` for `"development"` ou `"staging"`.
- Em `"production"` (ou qualquer ambiente não autorizado, inclusive quando `NODE_ENV` estiver ausente), as rotas `/api/docs` e `/api/docs/openapi.json` **não devem ser registradas** (retornando `404` padrão do `notFoundHandler`).
- Para testes automatizados, `CreateAppOptions` pode aceitar flag explícita `enableSwagger?: boolean` (com padrão derivado de `isSwaggerEnabledForEnvironment(process.env.NODE_ENV)`), garantindo que nunca haja override acidental que ative em produção no `createCompositionRoot()`.

### RF-02 — Cobertura Completa de Todos os 11 Módulos e 84 Rotas
O documento OpenAPI 3.1 (`GET /api/docs/openapi.json`) deve documentar integralmente:
1. **System (1):** `GET /health`
2. **Auth (14):** `/api/v1/auth/csrf`, `/register`, `/identify`, `/login`, `/refresh`, `/logout`, `/password-reset`, `/password-reset/confirm`, `/account-reactivation`, `/account-reactivation/confirm`, `/me`, `/onboarding`, `/request-mfa`, `/validate-mfa`
3. **Users (5):** `/api/v1/users/me` (`GET`, `PATCH`), `/me/profile-image` (`POST` `multipart/form-data`), `/me/deactivate`, `/:userId/reactivate` (Admin)
4. **Accounts (7):** `POST/GET /api/v1/accounts`, `GET/PATCH/DELETE /:accountId`, `PATCH /:accountId/deactivate`, `PATCH /:accountId/reactivate`
5. **Categories (8):** `GET/POST /api/v1/categories`, `GET /:categoryId/deletion-impact`, `GET/PATCH/DELETE /:categoryId`, `PATCH /:categoryId/deactivate`, `PATCH /:categoryId/reactivate`
6. **Transactions (6):** `POST/GET /api/v1/transactions`, `GET /:transactionId/deletion-impact`, `GET/DELETE /:transactionId`, `PATCH /:transactionId/confirm`
7. **Recurring Transactions (7):** `GET/POST /api/v1/recurring-transactions`, `GET/PATCH/DELETE /:recurringId`, `PATCH /:recurringId/deactivate`, `PATCH /:recurringId/reactivate`
8. **Budgets (6):** `GET/POST /api/v1/budgets`, `POST /copy-previous`, `GET/PATCH/DELETE /:budgetId`
9. **Dashboard (1):** `GET /api/v1/dashboard`
10. **Goals (7):** `POST/GET /api/v1/goals`, `GET/PATCH/DELETE /:goalId`, `POST/GET /:goalId/contributions`
11. **Friendships (10):** `/users/search`, `GET/POST /`, `/requests/received`, `/requests/sent`, `/blocked`, `PATCH /:friendshipId/{accept,decline,block}`, `DELETE /:friendshipId`
12. **Groups (12):** `POST/GET /`, `GET /invites`, `GET/PATCH /:groupId`, `POST /:groupId/invites`, `PATCH /:groupId/invites/{accept,decline}`, `PATCH /:groupId/leave`, `DELETE /:groupId/members/:memberId`, `POST/GET /:groupId/contributions`

### RF-03 — Autenticação, CSRF e "Try it out" Funcional
- Declarar os `securitySchemes` reais da API:
  - `cookieAuth` (`apiKey` em `cookie`, nome `mc_access_token` / nome real de `AUTH_COOKIE_NAMES.access`)
  - `csrfHeader` (`apiKey` em `header`, nome `x-csrf-token`)
- Configurar Swagger UI com `withCredentials: true`, `persistAuthorization: true` e `requestInterceptor` (no `swaggerOptions` ou script de inicialização) para ler o cookie `csrf` quando presente no navegador e injetar `x-csrf-token` em mutações, facilitando o uso em `development`/`staging`.

### RF-04 — Segurança e Isolamento de CSP
- Não relaxar o `helmet()` global da API; aplicar override de `Content-Security-Policy` **exclusivamente** no subcaminho `/api/docs` para permitir os assets estáticos do Swagger UI.
- Não expor segredos, credenciais ou variáveis de ambiente na especificação OpenAPI.
- Garantir que `GET /api/docs/openapi.json` retorne `Cache-Control: no-store`.

## Critérios de Aceite
- [ ] Dependências `swagger-ui-express` e `@types/swagger-ui-express` instaladas em `backend/package.json`.
- [ ] `GET /api/docs` e `GET /api/docs/openapi.json` disponíveis quando `NODE_ENV` é `"development"` ou `"staging"`, e indisponíveis (`404`) em `"production"`.
- [ ] Todas as 84 rotas reais (11 módulos + `/health`) presentes em `paths` do documento OpenAPI 3.1 com tags, parâmetros, request bodies (derivados dos schemas Zod quando aplicável), respostas de sucesso/erro e requisitos de segurança (`cookieAuth` / `csrfHeader`).
- [ ] CSP estrito mantido nas rotas `/api/v1/*` e `/health`, relaxado apenas para `/api/docs`.
- [ ] Testes automatizados cobrindo geração/integridade do documento OpenAPI, cobertura das 84 rotas, ativação por ambiente (`development`, `staging`, `production`) e headers de resposta.
- [ ] `yarn tsc --noEmit` (`src/` e novos testes) com `0` erros e suíte de testes passando.
