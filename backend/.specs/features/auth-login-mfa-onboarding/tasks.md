# Tasks — Login (`email -> senha -> mfa`) e Retomada de Onboarding

## Backend (`backend/`)

- [ ] **1. Schemas, interfaces e DTOs de auth**
  - [ ] Adicionar `passwordVerified?: boolean` em `ChallengeMetadata["issued"]` (`backend/src/modules/auth/domain/interfaces/auth.interfaces.ts` / `challenge.entity.ts`).
  - [ ] Adicionar `identifyEmailSchema` e `metadata` opcional em `loginSchema` / `requestMfaSchema` (`challengeId` opcional) em `backend/src/modules/auth/presentation/schemas/auth.schemas.ts`.
  - [ ] Adicionar DTOs de saída para `identifyEmail` e `getOnboardingStatus` em `backend/src/modules/auth/application/dto/`.

- [ ] **2. Regras de negócio em `AuthService`**
  - [ ] Implementar `identifyEmail` em `backend/src/modules/auth/application/services/auth.service.ts`.
  - [ ] Alterar `login` para validar senha, disparar desafio MFA com `passwordVerified: true` e retornar `{ sent: true, challengeId, nextAttemptAt }` sem gerar sessão ainda.
  - [ ] Proteger `requestMfa` (reenvio de usuário cadastrado exige `challengeId` pré-validado por senha) e `validateMfa` (usuário cadastrado exige `challenge.metadata.issued.passwordVerified === true`).

- [ ] **3. Rotas HTTP em `auth.routes.ts`**
  - [ ] Registrar `POST /api/v1/auth/identify` (com `validateCsrf`).
  - [ ] Atualizar `POST /api/v1/auth/login` para retornar `mapRequestMfaOutput(result)` sem `setAuthenticationCookies`.
  - [ ] Registrar `GET /api/v1/auth/onboarding` lendo `__Secure-mc_onboarding`, validando o JWT e limpando o cookie se expirado ou se o usuário já estiver cadastrado.
  - [ ] Chamar `clearOnboardingCookie(response)` em `POST /api/v1/auth/register`.

- [ ] **4. Testes do backend**
  - [ ] Atualizar/adicionar testes unitários e de rotas em `backend/test/auth/` cobrindo:
    - `POST /identify` (novo usuário, usuário ativo, usuário inativo);
    - `POST /login` retornando desafio MFA sem cookies de sessão;
    - Bloqueio de `request-mfa` / `validate-mfa` sem senha prévia para usuário cadastrado;
    - `GET /onboarding` (sem cookie, cookie válido, cookie expirado, usuário já cadastrado) e limpeza do cookie no `POST /register`.

## Frontend (`frontend/`)

- [ ] **5. Serviço de autenticação**
  - [ ] Adicionar `identifyEmail` e `getOnboardingStatus`, e atualizar `login` e `requestMfa` em `frontend/services/auth.service.ts`.

- [ ] **6. Telas de autenticação e onboarding**
  - [ ] Atualizar `frontend/components/ui/smoke-login.tsx` para verificar `getOnboardingStatus()` ao montar (redirecionando para `/register?email=...` se ativo) e implementar o formulário em 2 etapas (`email` -> `senha`).
  - [ ] Atualizar `frontend/components/ui/smoke-mfa-verify.tsx` para enviar `challengeId` opcional no reenvio de código.
  - [ ] Atualizar `frontend/components/ui/smoke-register.tsx` para usar `getOnboardingStatus()` como fallback de preenchimento do e-mail quando `sessionStorage` estiver vazio.

- [ ] **7. Verificação final**
  - [ ] Rodar testes de `auth` no backend.
  - [ ] Rodar `yarn lint` e `yarn build` no frontend.
