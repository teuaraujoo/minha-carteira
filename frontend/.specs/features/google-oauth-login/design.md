# Design — Frontend Login Social com Google OAuth

## 1. Serviços e Tipos
- `frontend/services/auth.service.ts`:
  - `OAuthProvider = "GOOGLE"`.
  - `IdentifyEmailResponseDto`: adicionar `hasPassword?: boolean` e `authProviders?: OAuthProvider[]`.
  - `OnboardingStatusResponseDto`: adicionar `oauthProvider?: OAuthProvider` e `suggestedName?: string | null` na variante `{ active: true }`.
  - `RegisterPayload`: tornar `password?: string` opcional (omitir do JSON quando `undefined`).
  - `getGoogleOAuthStartUrl()`: retorna `"/api/v1/auth/oauth/google/start"`.
- `frontend/services/users.service.ts`:
  - `UserProfileDto`: adicionar `hasPassword: boolean` e `authProviders: OAuthProvider[]`.

## 2. Tela de Login (`frontend/app/login/page.tsx` + `frontend/components/ui/smoke-login.tsx`)
- `app/login/page.tsx`: ler `oauthError` e `reason` de `searchParams` e repassar como props opcionais (`initialOAuthError`, `initialRestrictionReason`) para `SmokeLogin`.
- `smoke-login.tsx`:
  - **NÃO alterar o visual do `<ProviderButton>` nem do `<GoogleIcon>`!**
  - Comportamento padrão de `onGoogleSignIn`: chamar `window.location.assign(authService.getGoogleOAuthStartUrl())` mantendo estado `busy === "google"` até o navegador sair da página.
  - Mapear `initialOAuthError` (`cancelled`, `invalid_state`, `oauth_unavailable`, `email_not_verified`, `callback_failed`) para mensagens amigáveis em `pt-BR`.
  - Mapear `initialRestrictionReason` (`INVITE_ONLY`, `INVITE_EXPIRED`, `ACCOUNT_SUSPENDED_BY_ADMIN`) diretamente para o estado `accessRestriction` existente.
  - No `submitForm` (etapa `email`): se `result.isRegistered && result.hasPassword === false`, manter na etapa `email` e exibir mensagem amigável orientando entrar com Google ou definir uma senha em "Esqueci minha senha".

## 3. Tela de Cadastro (`frontend/components/ui/smoke-register.tsx`)
- Consultar `authService.getOnboardingStatus()` na montagem (inclusive quando `initialEmail` já vier na querystring, para detectar `oauthProvider === "GOOGLE"` e `suggestedName`!).
- Quando `isOAuthOnboarding` (`oauthProvider === "GOOGLE"`):
  - Pré-preencher `name` com `suggestedName` se o campo estiver vazio.
  - Ocultar indicador de "Etapa 1 de 2" / Etapa 2 (senha) e usar schema de validação sem `password`/`passwordConfirmation`.
  - Enviar `authService.register({ name, username, phone, email })` sem `password`, limpar sessão pendente, limpar cache do React Query se aplicável e navegar para `/`.
- Manter 100% intacto o fluxo de 2 etapas com senha quando o cadastro vier de MFA por e-mail.

## 4. Tela de Configurações (`frontend/components/settings/settings-view.tsx`)
- Em *Segurança e Acesso*:
  - Se `profile.authProviders?.includes("GOOGLE")`, renderizar um `Badge` discreto `"Conectado com Google"` junto ao título ou acima dos botões.
  - Se `profile.hasPassword === false`, mudar o texto do botão de senha para `"Enviar link para definir senha"`.
