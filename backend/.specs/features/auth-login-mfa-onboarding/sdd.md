# SDD — Login (`email -> senha -> mfa`) e Retomada de Onboarding

## Arquitetura e Fluxos

```mermaid
flowchart TD
    A["Acessa /login"] --> B["GET /api/v1/auth/onboarding"]
    B -->|active: true| R["Redirect -> /register?email=..."]
    B -->|active: false| C["Etapa 1: Informa e-mail"]
    C --> D["POST /api/v1/auth/identify"]
    D -->|isRegistered: false| E["Envia MFA (onboarding) -> /login/mfa"]
    E --> F["POST /api/v1/auth/validate-mfa"]
    F -->|Seta __Secure-mc_onboarding| R
    D -->|isRegistered: true| G["Etapa 2: Informa senha"]
    G --> H["POST /api/v1/auth/login"]
    H -->|Valida senha e envia MFA| I["/login/mfa"]
    I --> J["POST /api/v1/auth/validate-mfa"]
    J -->|Seta __Secure-mc_access + refresh| K["/accounts"]
```

---

## Contratos do Backend (`backend/src/modules/auth`)

### 1. `POST /api/v1/auth/identify` (novo)

- **Middleware:** `validateCsrf`.
- **Schema (`identifyEmailSchema`):**
  ```ts
  z.object({
    email: z.string({ error: "E-mail deve ser um texto." }).trim().email("E-mail inválido.").toLowerCase(),
    metadata: requestMetadataSchema,
  }).strict();
  ```
- **Comportamento no `AuthService.identifyEmail`:**
  1. Consulta `this.userService.findAuthStatusByEmail(normalizedEmail)`.
  2. Se existir usuário com `status !== UserStatus.ACTIVE`: lança `AppError` `403 FORBIDDEN` (`"Sua conta está inativa. Reative-a para continuar."`).
  3. Se existir usuário `ACTIVE`: retorna `{ isRegistered: true }`.
  4. Se não existir usuário: executa o envio do desafio MFA (`requestMfa` interno, `passwordVerified: false`) e retorna `{ isRegistered: false, sent: true, challengeId, nextAttemptAt }`.
- **Resposta `200` (`sendSuccess`):**
  - Cadastrado: `{ isRegistered: true }`
  - Não cadastrado: `{ isRegistered: false, sent: true, challengeId: string, nextAttemptAt: string }`

### 2. `POST /api/v1/auth/login` (alterado)

- **Middleware:** `validateCsrf`.
- **Schema (`loginSchema`):** mantém `identifier` e `password`, adicionando `metadata: requestMetadataSchema`.
- **Comportamento no `AuthService.login`:**
  1. Valida `identifier` + `password` e status `ACTIVE` do usuário (mantendo as mesmas validações e mensagens de erro de credenciais inválidas / conta inativa).
  2. **Não** cria `RefreshToken` nem retorna `accessToken`/`refreshToken` ainda.
  3. Gera e envia o desafio MFA para `user.email`, gravando `passwordVerified: true` dentro do JSON `Challenge.metadata.issued` (sem alterar o schema Prisma).
  4. Retorna `{ sent: true, challengeId, nextAttemptAt }`.
- **Resposta `200` (`sendSuccess`):**
  - `{ sent: true, challengeId: string, nextAttemptAt: string }`
  - **Não** chama `setAuthenticationCookies` nesta rota.

### 3. `POST /api/v1/auth/request-mfa` e `POST /api/v1/auth/validate-mfa` (blindagem)

- **Sem migration Prisma:** `Challenge.metadata` já é armazenado como `Json` (`ChallengeMetadata`). Basta adicionar o campo opcional `passwordVerified?: boolean` em `ChallengeMetadata.issued` (em `auth.interfaces.ts` / `challenge.entity.ts`).
- **Em `requestMfa`:**
  - Quando chamado publicamente via `POST /api/v1/auth/request-mfa`:
    - Se `existingUser` for encontrado: só permite gerar um novo desafio (caso de reenvio na tela `/login/mfa`) se o request informar um `challengeId` válido/recente pertencente ao mesmo `email` cujo `metadata.issued.passwordVerified === true` (ou se vier de fluxo interno já autenticado por senha). Caso contrário, rejeita com `403 FORBIDDEN` (`"Informe sua senha antes de solicitar o código de verificação."`).
- **Em `validateMfa`:**
  - Quando `existingUser` existe (`isRegistered: true`): verifica se `challenge.metadata.issued.passwordVerified === true`. Se não for `true`, rejeita com `403 FORBIDDEN` (`"Validação de senha obrigatória antes do MFA."`) sem emitir cookies de sessão.

### 4. `GET /api/v1/auth/onboarding` (novo)

- **Middleware:** nenhum (`validateOrigin` opcional ou leitura direta do cookie `HttpOnly`).
- **Comportamento:**
  1. Lê `request.cookies?.[AUTH_COOKIE_NAMES.onboarding]`.
  2. Se ausente, retorna `200` com `{ active: false }`.
  3. Valida o JWT com `jwtProvider.verifyOnboardingToken(token)`:
     - Se inválido/expirado: limpa o cookie (`clearOnboardingCookie(response)`) e retorna `200` com `{ active: false }`.
  4. Consulta `userService.findAuthStatusByEmail(claims.email)`:
     - Se o usuário já existir (cadastro já concluído): limpa o cookie (`clearOnboardingCookie(response)`) e retorna `200` com `{ active: false }`.
  5. Caso contrário, retorna `200` com `{ active: true, email: claims.email }`.

### 5. `POST /api/v1/auth/register` (ajuste)

- Após `userService.registerUser(...)` concluir com sucesso, chamar `clearOnboardingCookie(response)` antes de enviar `sendCreated(response, user)`.

---

## Contratos e Comportamento no Frontend (`frontend/`)

### 1. `frontend/services/auth.service.ts`

- Adicionar tipos e métodos:
  - `identifyEmail({ email })`: `POST /api/v1/auth/identify`
  - `getOnboardingStatus()`: `GET /api/v1/auth/onboarding` → `{ active: boolean; email?: string }`
  - Atualizar `login({ identifier, password })` para retornar `RequestMfaResponse` (`{ sent: true; challengeId: string; nextAttemptAt: string }`) em vez de `{ user }`.
  - Atualizar `requestMfa({ email, challengeId? })` para aceitar `challengeId` opcional no reenvio.

### 2. `frontend/components/ui/smoke-login.tsx`

- **Ao montar (`useEffect`):**
  - Chama `authService.getOnboardingStatus()`.
  - Se `active && email`: chama `savePendingAuthEmail(email)` e executa `router.replace(\`/register?email=${encodeURIComponent(email)}\`)`.
  - Enquanto a checagem inicial estiver em andamento, mantém um estado `checkingOnboarding` para evitar exibir o formulário antes do redirect.
- **Estado de etapas (`step: "email" | "password"`):**
  - **Etapa `"email"`:** usuário preenche e-mail → chama `authService.identifyEmail({ email })`.
    - Se `!result.isRegistered`: salva `savePendingAuthEmail`, `savePendingMfaChallenge`, redireciona para `/login/mfa?email=...`.
    - Se `result.isRegistered`: muda para `step = "password"`, exibe o e-mail selecionado (com botão `"Alterar e-mail"` para voltar à etapa `"email"`) e o campo de senha.
  - **Etapa `"password"`:** usuário informa senha → chama `authService.login({ identifier: email, password })`.
    - Salva `savePendingMfaChallenge({ challengeId, nextAttemptAt })` e redireciona para `/login/mfa?email=...`.

### 3. `frontend/components/ui/smoke-mfa-verify.tsx`

- No `handleResend`, envia `{ email: targetEmail, challengeId: pendingChallenge?.challengeId }` para `authService.requestMfa(...)` para suportar o reenvio tanto no onboarding quanto no login com senha verificada.

### 4. `frontend/components/ui/smoke-register.tsx`

- Se `initialEmail` e `persistedEmail` estiverem vazios ao montar a tela `/register`, consultar `authService.getOnboardingStatus()` e preencher o campo `email` caso `active && email`.
