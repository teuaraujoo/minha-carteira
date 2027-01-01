# Requirements — Login Social com Google OAuth 2.0 (OIDC + PKCE)

## 1. Visão Geral
Permitir autenticação social via **Google OAuth 2.0 / OpenID Connect com PKCE** diretamente no módulo `auth` do backend Express, sem dependências de provedores pagos de autenticação e sem instalar novos pacotes npm, reaproveitando cookies `HttpOnly`, sessões `RefreshToken`, proteção CSRF, fluxo de onboarding (`__Secure-mc_onboarding`) e regras de acesso (`invite_only_enabled`, `INACTIVE`, `ADMIN`).

## 2. Requisitos Funcionais (EARS)

### RF-01 — Persistência de identidades OAuth e senha opcional
- **RF-01.1:** O sistema SHALL tornar `users.password_hash` anulável (`VARCHAR` / `String?`) para suportar usuários criados exclusivamente via login social, preservando integralmente o hash de usuários já existentes.
- **RF-01.2:** O sistema SHALL persistir vínculos sociais em `user_oauth_accounts` (`id`, `user_id` FK `ON DELETE CASCADE`, `provider` enum `OAuthProvider` com valor `GOOGLE`, `provider_account_id` `VARCHAR(255)`, `email` `VARCHAR(255)`, `created_at`, `updated_at`), com chave única `(provider, provider_account_id)` e índice em `user_id`.
- **RF-01.3:** A migration Prisma SHALL incluir `BEGIN; ... COMMIT;`, registro idempotente em `_prisma_migrations` (com `checksum` ≤ 64 caracteres) e arquivo `down.sql` reversível que só restaura `NOT NULL` em `password_hash` se não existirem usuários com `password_hash IS NULL`.

### RF-02 — Início do fluxo OAuth (`GET /api/v1/auth/oauth/google/start`)
- **RF-02.1:** WHEN o cliente requisita `GET /api/v1/auth/oauth/google/start`, o sistema SHALL gerar `state` aleatório criptograficamente seguro, `nonce` aleatório e par PKCE (`code_verifier` + `code_challenge` com `S256`).
- **RF-02.2:** O sistema SHALL assinar `{ state, codeVerifier, nonce, type: "oauth_state" }` em um JWT HS256 de curta duração (10 minutos), gravá-lo em cookie `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/v1/auth/oauth` (`__Secure-mc_oauth_state`) e responder com `302 Found` para `https://accounts.google.com/o/oauth2/v2/auth` com `scope="openid email profile"`, `response_type="code"`, `code_challenge_method="S256"`, `state`, `nonce`, `client_id` e `redirect_uri`.
- **RF-02.3:** IF `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` ou `GOOGLE_OAUTH_REDIRECT_URI` não estiverem configuradas, o sistema SHALL redirecionar para `/login?oauthError=oauth_unavailable` (sem vazar detalhes internos).

### RF-03 — Callback OAuth (`GET /api/v1/auth/oauth/google/callback`)
- **RF-03.1:** O sistema SHALL sempre limpar o cookie `__Secure-mc_oauth_state` na resposta do callback (sucesso ou erro).
- **RF-03.2:** IF o Google retornar `error` (ex.: `access_denied`), o sistema SHALL redirecionar para `/login?oauthError=cancelled`.
- **RF-03.3:** O sistema SHALL validar presença de `code`, `state` e cookie `__Secure-mc_oauth_state`, verificar assinatura/expiração do cookie e comparar `state` via comparação em tempo constante (`timingSafeEqual`). Em caso de falha, redirecionar para `/login?oauthError=invalid_state`.
- **RF-03.4:** O sistema SHALL trocar `code` no endpoint `https://oauth2.googleapis.com/token` (usando `code_verifier`, `client_id`, `client_secret`, `redirect_uri` e timeout de 10s) e validar criptograficamente o `id_token` contra o JWKS oficial do Google (`https://www.googleapis.com/oauth2/v3/certs`, com cache respeitando `Cache-Control` e recarga em `kid` desconhecido), verificando assinatura RS256, `iss` (`https://accounts.google.com` ou `accounts.google.com`), `aud === GOOGLE_OAUTH_CLIENT_ID`, `exp`, `nonce === cookie.nonce`, `sub` não vazio e `email_verified === true`.
- **RF-03.5 (Vínculo já existente):** WHEN `(GOOGLE, sub)` já existir em `user_oauth_accounts`, o sistema SHALL carregar o usuário dono:
  - Se `status === ACTIVE`: emitir cookies de sessão (`__Secure-mc_access`, `__Secure-mc_refresh`, `__Secure-mc_csrf`), limpar `__Secure-mc_onboarding` e redirecionar `302` para `/`.
  - Se `status === INACTIVE` e `deactivatedByType === ADMIN`: NÃO emitir sessão e redirecionar `302` para `/login?reason=ACCOUNT_SUSPENDED_BY_ADMIN`.
  - Se `status === INACTIVE` (auto-desativada): NÃO emitir sessão e redirecionar `302` para `/reactivate-account?email=<email>&deactivatedAt=<iso>`.
- **RF-03.6 (Vinculação automática por e-mail verificado):** WHEN `(GOOGLE, sub)` não existir, mas o e-mail normalizado existir em `users`:
  - Se `status === ACTIVE`: criar vínculo em `user_oauth_accounts` (idempotente sob concorrência), preservar `passwordHash`, emitir cookies de sessão (`access`, `refresh`, `csrf`), limpar onboarding e redirecionar `302` para `/`.
  - Se `status === INACTIVE`: aplicar exatamente os mesmos bloqueios/redirecionamentos de RF-03.5 **sem** criar vínculo nem abrir sessão.
- **RF-03.7 (Novo usuário):** WHEN nem vínculo nem usuário existirem para o e-mail verificado:
  - Verificar a política `invite_only_enabled` + `access_invites` (mesma regra de `identifyEmail`). Se bloqueado, redirecionar `302` para `/login?reason=INVITE_ONLY` ou `/login?reason=INVITE_EXPIRED`.
  - Se permitido, emitir cookie `__Secure-mc_onboarding` contendo `{ email, challengeId, oauth: { provider: "GOOGLE", providerAccountId: sub, suggestedName } }` e redirecionar `302` para `/register?email=<email>`.

### RF-04 — Onboarding e Cadastro sem senha para OAuth
- **RF-04.1:** `GET /api/v1/auth/onboarding` SHALL retornar `{ active: true, email, oauthProvider?: "GOOGLE", suggestedName?: string | null }` quando o cookie `__Secure-mc_onboarding` estiver ativo com payload OAuth, mantendo `{ active: true, email }` para onboarding via MFA.
- **RF-04.2:** `POST /api/v1/auth/register` SHALL aceitar `password` opcional **exclusivamente** quando houver cookie `__Secure-mc_onboarding` válido com `oauth.provider === "GOOGLE"` e `onboarding.email === body.email`. Nesse caso, SHALL criar o `User` com `passwordHash = null`, criar o vínculo em `user_oauth_accounts` e consumir o convite de acesso (se aplicável) na mesma transação atômica, emitir os cookies de sessão (`access`, `refresh`, `csrf`) e limpar `__Secure-mc_onboarding`.
- **RF-04.3:** WHEN `POST /api/v1/auth/register` for chamado sem onboarding OAuth válido (ou com e-mail divergente do token), `password` SHALL continuar estritamente obrigatória (mínimo 8 caracteres).

### RF-05 — Compatibilidade com Login Tradicional, Senha e Perfil
- **RF-05.1:** `POST /api/v1/auth/identify` SHALL incluir `hasPassword: boolean` e `authProviders: OAuthProvider[]` quando `isRegistered === true`, mantendo compatibilidade retroativa.
- **RF-05.2:** `POST /api/v1/auth/login` SHALL rejeitar com `401` (`"Credenciais inválidas."`) se o usuário tiver `passwordHash === null`, sem lançar erro interno no `bcrypt.compare`.
- **RF-05.3:** `AuthService.confirmPasswordReset` SHALL pular a checagem de reutilização da senha anterior quando `recipient.passwordHash === null`, permitindo que contas criadas via Google definam uma senha pela primeira vez via link de e-mail.
- **RF-05.4:** `GET /api/v1/users/me` SHALL incluir `hasPassword: boolean` e `authProviders: OAuthProvider[]`.
- **RF-05.5:** OpenAPI 3.1 (`openapi-document.ts`, `auth.paths.ts`, `users.paths.ts`) SHALL documentar todas as rotas e campos adicionados.

## 3. Requisitos Não Funcionais e Segurança
- Zero novas dependências npm em `backend/package.json`.
- Nenhum segredo (`GOOGLE_OAUTH_CLIENT_SECRET`, `id_token`, `access_token`, `code`, `code_verifier`) pode ser logado ou exposto em respostas HTTP.
- Redirecionamentos do callback devem apontar exclusivamente para caminhos internos seguros derivados de `FRONTEND_URL` (sem open redirect).
- Cobertura de testes unitários e de rotas cobrindo todos os cenários OAuth (start, callback happy paths, auto-link, novo usuário, invite-only, inativo, suspenso por admin, state inválido, nonce inválido, `email_verified=false`, register sem senha, login bloqueado sem senha e password reset definindo 1ª senha).
