# Design — Login Social com Google OAuth 2.0 (OIDC + PKCE)

## 1. Modelagem de Dados (`backend/prisma/schema.prisma`)

```prisma
enum OAuthProvider {
  GOOGLE
}

model User {
  // ...
  passwordHash  String?            @map("password_hash")
  oauthAccounts UserOAuthAccount[]
}

model UserOAuthAccount {
  id                String        @id @default(uuid()) @db.Uuid
  userId            String        @map("user_id") @db.Uuid
  provider          OAuthProvider
  providerAccountId String        @map("provider_account_id") @db.VarChar(255)
  email             String        @db.VarChar(255)
  createdAt         DateTime      @default(now()) @map("created_at")
  updatedAt         DateTime      @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@index([userId])
  @@map("user_oauth_accounts")
}
```

### Migration SQL Reversível
- Pasta: `backend/prisma/migrations/20270101120000_add_google_oauth_accounts/`
- `migration.sql`: encapsulado em `BEGIN; ... COMMIT;`, idempotente (`DO $$ ... CREATE TYPE "OAuthProvider" ... END $$;`, `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;`, `CREATE TABLE IF NOT EXISTS "user_oauth_accounts" ...`, índices/FK idempotentes e registro em `_prisma_migrations` com `checksum` ≤ 64 caracteres).
- `down.sql`: encapsulado em `BEGIN; ... COMMIT;`, remove `user_oauth_accounts` e tipo `"OAuthProvider"`, verifica se há `users` com `password_hash IS NULL` antes de restaurar `SET NOT NULL` (lançando erro claro se houver, para evitar perda silenciosa), e remove o registro de `_prisma_migrations`.

## 2. Arquitetura no Módulo `auth` e `users`

### 2.1 Contrato e Provedor Google OIDC (`backend/src/modules/auth/`)
- `domain/enums/auth.enums.ts`: adicionar `OAuthProvider = { GOOGLE: "GOOGLE" }`.
- `domain/interfaces/oauth-account-repository.interface.ts`: interface `IOAuthAccountRepository` dedicada (`findByProviderAccount`, `findProvidersByUserId`, `create`).
- `infrastructure/repositories/oauth-account.repository.ts`: `PrismaOAuthAccountRepository`.
- `application/contracts/google-oauth.contract.ts`: interface `GoogleOAuthClient` (`isConfigured()`, `buildAuthorizationUrl(params)`, `exchangeCodeAndVerifyIdToken(params)`) retornando `{ providerAccountId, email, emailVerified, name }`.
- `infrastructure/oauth/google-oauth.client.ts`: implementação nativa usando `fetch` + `node:crypto` + `jsonwebtoken`:
  - `buildAuthorizationUrl`: monta URL de `https://accounts.google.com/o/oauth2/v2/auth` com `client_id`, `redirect_uri`, `response_type=code`, `scope=openid email profile`, `state`, `nonce`, `code_challenge`, `code_challenge_method=S256`, `prompt=select_account`.
  - `exchangeCodeAndVerifyIdToken`:
    - `POST https://oauth2.googleapis.com/token` (`application/x-www-form-urlencoded`, `AbortSignal.timeout(10_000)`).
    - Decodifica header do `id_token` para obter `kid` e `alg === "RS256"`.
    - Busca JWK correspondente em `https://www.googleapis.com/oauth2/v3/certs` com cache em memória por `max-age` (e retry único forçando refresh se `kid` não estiver no cache).
    - Converte JWK em `KeyObject` com `crypto.createPublicKey({ key: jwk, format: "jwk" })` e valida assinatura + `aud` + `iss` + `exp` via `jwt.verify(idToken, publicKey, { algorithms: ["RS256"], audience: clientId, issuer: ["https://accounts.google.com", "accounts.google.com"] })`.
    - Valida `payload.nonce === expectedNonce`, `payload.email_verified === true`, `payload.sub` e `payload.email` não vazios.

### 2.2 Cookies e JWT
- `auth-cookies.ts`:
  - Adicionar `AUTH_COOKIE_NAMES.oauthState = "__Secure-mc_oauth_state"` com opções `{ httpOnly: true, secure: true, sameSite: "lax", path: "/api/v1/auth/oauth", maxAge: 10 * 60 * 1000 }`.
  - Helpers `setOAuthStateCookie` e `clearOAuthStateCookie`.
  - No callback bem-sucedido de login, também gravar `__Secure-mc_csrf` via `createCsrfToken()` + `CSRF_COOKIE_OPTIONS` junto com `setAuthenticationCookies` para que o frontend autenticado já chegue pronto para mutações.
- `jsonwebtoken.provider.ts` & `auth.contracts.ts`:
  - Adicionar `signOAuthStateToken` / `verifyOAuthStateToken` (`type: "oauth_state"`, TTL 10 min, claims `st`, `cv`, `nc`).
  - Estender `OnboardingTokenSubject` e `VerifiedOnboardingToken` com `oauth?: { provider: OAuthProvider; providerAccountId: string; suggestedName: string | null }` (mantendo retrocompatibilidade total com MFA).

### 2.3 `AuthService` & `UserService`
- `AuthService.startGoogleOAuth()`: gera `state` (32 bytes hex), `nonce` (32 bytes hex), `codeVerifier` (32 bytes base64url) e `codeChallenge` (`SHA-256` base64url), assina `stateToken` e retorna `{ authorizationUrl, stateToken }`.
- `AuthService.handleGoogleOAuthCallback(input)`: executa a validação `state` (`timingSafeEqual`), troca/verificação do `id_token`, e resolve:
  - Retorno discriminado:
    - `{ outcome: "authenticated"; accessToken; refreshToken }`
    - `{ outcome: "onboarding"; onboardingToken; email }`
    - `{ outcome: "inactive"; email; inactivatedAt }`
    - `{ outcome: "suspended" }`
    - `{ outcome: "invite_restricted"; reason: "INVITE_ONLY" | "INVITE_EXPIRED" }`
- `AuthService.registerWithInviteGuard(input, oauthContext?)`:
  - Quando `oauthContext` estiver presente (e `oauthContext.email === input.email`), aceita `password` ausente, cria `User` com `passwordHash: null` + `UserOAuthAccount` + consome `AccessInvite` atomicamente dentro de `prisma.$transaction`.
- `User` entity (`users.entity.ts`):
  - `passwordHash: string | null`, getter `hasPassword: boolean` (`this.userPasswordHash !== null`).
  - `User.prepareCreation` aceita `passwordHash: string | null` (validando não vazio quando `string`).
- `UserService.getMyProfile`: retorna `hasPassword` e `authProviders`.
- `AuthService.identifyEmail`: retorna `hasPassword` e `authProviders` quando `isRegistered === true`.
- `AuthService.login`: retorna `401` (`"Credenciais inválidas."`) se `credentials.passwordHash === null`.
- `AuthService.confirmPasswordReset`: só chama `passwordHasher.compare` se `recipient.passwordHash !== null`.

### 2.4 Rotas HTTP e Redirecionamento Seguro
- `GET /api/v1/auth/oauth/google/start`
- `GET /api/v1/auth/oauth/google/callback`
- Todas as URLs de redirecionamento são construídas com `new URL(path, frontendUrl)` usando `frontendUrl` configurada no composition root (`FRONTEND_URL`), jamais aceitando destino livre do usuário.
