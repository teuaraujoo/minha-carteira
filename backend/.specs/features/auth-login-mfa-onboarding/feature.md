# Fluxo de Login (`email -> senha -> mfa -> sistema`) e Retomada de Onboarding

> **Status da spec:** Proposta pronta para revisão e implementação no módulo `auth` do backend e nas telas de autenticação do frontend.

## Objetivo

Atualizar o fluxo de entrada da aplicação para:

1. Exigir **e-mail, senha e código MFA** (`email -> senha -> mfa -> sistema`) para usuários já cadastrados na base de dados, eliminando o acesso direto apenas com e-mail + MFA;
2. Manter o fluxo `email -> mfa -> /register` para novos usuários ainda não cadastrados;
3. Detectar automaticamente em `/login` se existe um cookie de onboarding ativo (`__Secure-mc_onboarding`) — mesmo que o usuário tenha fechado a aba ou desistido temporariamente — e redirecioná-lo automaticamente para `/register` com o e-mail preenchido.

## Escopo

### Incluído nesta etapa (`auth-login-mfa-onboarding`)

- **Backend (`backend/src/modules/auth`):**
  - Novo endpoint `POST /api/v1/auth/identify` para identificar se o e-mail já possui cadastro:
    - Usuário não cadastrado: dispara o desafio MFA e retorna `{ isRegistered: false, sent: true, challengeId, nextAttemptAt }`;
    - Usuário cadastrado e ativo: retorna `{ isRegistered: true }` sem enviar MFA ainda;
    - Usuário inativo: retorna `403 FORBIDDEN` (`"Sua conta está inativa. Reative-a para continuar."`).
  - Atualização de `POST /api/v1/auth/login` para validar identificador + senha e, em vez de emitir cookies de sessão imediatamente, disparar o desafio MFA vinculado à verificação prévia de senha e retornar `{ sent: true, challengeId, nextAttemptAt }`.
  - Proteção em `validateMfa` e `request-mfa` para impedir que um usuário cadastrado conclua autenticação apenas com MFA sem ter validado a senha antes (sem necessidade de alterações no schema do PostgreSQL).
  - Novo endpoint `GET /api/v1/auth/onboarding` para inspecionar o cookie `HttpOnly` `__Secure-mc_onboarding` e retornar `{ active: true, email }` ou `{ active: false }`.
  - Limpeza do cookie `__Secure-mc_onboarding` ao concluir `POST /api/v1/auth/register`.
- **Frontend (`frontend/components/ui`, `frontend/services`):**
  - Checagem automática de `GET /api/v1/auth/onboarding` ao abrir `/login`, redirecionando para `/register?email=...` quando `active: true`.
  - Formulário em duas etapas em `SmokeLogin` (`/login`): etapa de e-mail e, para usuários cadastrados, etapa de senha antes de redirecionar para `/login/mfa`.
  - Fallback em `SmokeRegister` (`/register`) para recuperar o e-mail via `GET /api/v1/auth/onboarding` caso o `sessionStorage` esteja vazio.
  - Suporte ao reenvio de código em `/login/mfa` compatível com desafios originados após validação de senha.

### Fora do escopo desta etapa

- Alterações no schema do PostgreSQL ou criação de novas migrations Prisma;
- Fluxo de login social com Google (botão visual já existente fora de escopo);
- Emissão automática de sessão autenticada ao concluir `/register` (mantido o redirecionamento pós-cadastro já existente, apenas limpando o cookie de onboarding).

## Regras de negócio

1. **Usuário já cadastrado:** nunca recebe cookies `__Secure-mc_access` / `__Secure-mc_refresh` apenas com senha ou apenas com MFA — ambos os fatores (senha + MFA) são obrigatórios na ordem `email -> senha -> mfa`.
2. **Usuário novo (onboarding):** após validar o MFA, recebe o cookie `HttpOnly` `__Secure-mc_onboarding` (TTL de 15 minutos, definido em `ONBOARDING_TOKEN_TTL_MS`). Enquanto esse token estiver válido e o e-mail ainda não tiver sido cadastrado, acessar `/login` redireciona automaticamente para `/register`.
3. **Encerramento do onboarding:** ao concluir `POST /api/v1/auth/register` (ou se o e-mail já existir no banco ao consultar `/onboarding`), o backend limpa o cookie `__Secure-mc_onboarding`.

## Critérios de aceite

- [ ] Usuário cadastrado que informa e-mail em `/login` passa para a etapa de senha, valida a senha, recebe o código MFA, valida o MFA em `/login/mfa` e entra em `/accounts`.
- [ ] Chamadas diretas a `POST /api/v1/auth/request-mfa` + `POST /api/v1/auth/validate-mfa` para um usuário cadastrado sem verificação prévia de senha são rejeitadas.
- [ ] Usuário novo que informa e-mail em `/login` vai direto para `/login/mfa` e, após validar o código, vai para `/register`.
- [ ] Usuário novo que fecha a aba após validar o MFA e acessa `/login` novamente dentro da validade do token de onboarding é redirecionado automaticamente para `/register` com o e-mail restaurado.
- [ ] Após concluir o cadastro em `/register`, o cookie `__Secure-mc_onboarding` é limpo e `/login` volta a exibir a tela normal de entrada.
