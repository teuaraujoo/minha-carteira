# Tasks — Backend Google OAuth 2.0 (OIDC + PKCE)

## Bloco A (`T-BE-01`) — Schema Prisma & Migration Reversível
1. Atualizar `backend/prisma/schema.prisma`: enum `OAuthProvider`, `User.passwordHash String?`, modelo `UserOAuthAccount` com relações, unique e índice.
2. Criar `backend/prisma/migrations/20270101120000_add_google_oauth_accounts/migration.sql` (`BEGIN; ... COMMIT;`, idempotente, registro em `_prisma_migrations` com `checksum` ≤ 64 chars) e `down.sql`.
3. Validar com `yarn prisma:validate` e `yarn prisma:generate` (sem aplicar em banco real).

## Bloco B (`T-BE-02`) — Auth OAuth, Users, OpenAPI e Testes
1. Atualizar entidade, interfaces, schemas, mapper e repositório de `users` para suportar `passwordHash: string | null`, `hasPassword` e `authProviders`.
2. Criar `IOAuthAccountRepository` + `PrismaOAuthAccountRepository` e `GoogleOAuthClient` + `HttpGoogleOAuthClient` (PKCE + JWKS RS256 nativo, zero novas libs).
3. Atualizar `auth.contracts.ts`, `jsonwebtoken.provider.ts`, `auth-cookies.ts`, `auth.schemas.ts`, `auth.service.ts`, `auth.routes.ts` e `compositon-root.ts` (lendo `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`).
4. Atualizar OpenAPI 3.1 (`openapi-document.ts`, `auth.paths.ts`, `users.paths.ts`) e atualizar/criar testes cobrindo todo o fluxo OAuth, register sem senha, login bloqueado sem senha, reset definindo 1ª senha e `swagger.routes.test.ts`.
5. Validar `yarn tsc --noEmit` (zero erros nos arquivos alterados) e executar as suítes `test/auth/*`, `test/users/*`, `test/docs/swagger.routes.test.ts` e `test/prisma/database-maintenance.test.ts`.
