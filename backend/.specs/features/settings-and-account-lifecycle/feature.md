# Feature: Ajustes de Ciclo de Vida da Conta (Desativação e Reativação) — Backend

## 1. Contexto e Objetivo

Os fluxos centrais de gerenciamento de perfil (`GET/PATCH /api/v1/users/me`, `POST /api/v1/users/me/profile-image`), desativação (`POST /api/v1/users/me/deactivate`) e reativação por e-mail (`POST /api/v1/auth/account-reactivation` e `POST /api/v1/auth/account-reactivation/confirm`) já existem no backend.

Para suportar a nova tela de **Configurações** e a nova experiência de **Conta Desativada no login** no frontend sem atritos de sessão ou ausência de contexto, esta especificação define dois ajustes pontuais no backend.

## 2. Requisitos Funcionais

### RF-01 — Limpeza de cookies de autenticação ao desativar a conta
- Quando o usuário autenticado chamar `POST /api/v1/users/me/deactivate` e a desativação for concluída com sucesso (`204 No Content`), além de marcar `status = INACTIVE`, registrar `inactivatedAt` e revogar todos os refresh tokens no banco, o backend **deve limpar os cookies HttpOnly de autenticação** (`clearAuthenticationCookies(response)`).
- Se a desativação falhar (ex.: usuário não encontrado ou já inativo, retornando `404`), o erro deve ser propagado normalmente sem alterar comportamento atual.

### RF-02 — Expor data de desativação na identificação de e-mail de conta inativa
- Quando `POST /api/v1/auth/identify` receber o e-mail de uma conta cadastrada com `status !== UserStatus.ACTIVE` (ex.: `INACTIVE`), o backend deve continuar respondendo `403 Forbidden` com `code: ErrorCode.FORBIDDEN` e mensagem `"Sua conta está inativa. Reative-a para continuar."`, passando a incluir no campo `details` do erro:
  ```json
  {
    "reason": "ACCOUNT_INACTIVE",
    "inactivatedAt": "2026-12-24T21:00:00.000Z"
  }
  ```
- Quando `inactivatedAt` estiver nulo no registro do usuário, `details.inactivatedAt` deve ser `null`.
- Os demais fluxos (`requestMfa`, `validateMfa`, `login`, `requestAccountReactivation`, `confirmAccountReactivation`) permanecem inalterados quanto às suas regras de segurança, rate limit e revogação de sessões.

### RF-03 — Garantir contrato de retorno completo de `GET /api/v1/users/me`
- Confirmar e preservar o retorno de `id`, `username`, `name`, `email`, `phone`, `role`, `capabilities`, `status`, `createdAt`, `updatedAt`, `inactivatedAt` e `profileImage` (`{ url, expiresAt } | null`) para consumo pela tela de Configurações.

## 3. Requisitos Não Funcionais e Segurança

- **Nenhuma alteração de schema Prisma ou migration** é necessária (`users.inactivated_at` já existe e é persistido).
- `POST /api/v1/users/me/deactivate` deve continuar exigindo autenticação (`authenticate`) e validação CSRF (`validateCsrf`).
- `POST /api/v1/auth/account-reactivation` deve continuar retornando `202 Accepted` com mensagem neutra (sem revelar se a conta existe ou está inativa) e respeitando rate limit e TTL de 15 minutos.
- `POST /api/v1/auth/account-reactivation/confirm` deve continuar exigindo CSRF, validando o token `{challengeId}.{secret}` com no máximo 3 tentativas inválidas, reativando a conta sem emitir sessão automática (exigindo login normal na sequência).
- Mensagens de erro, logs e comentários em português brasileiro; código e commits em inglês.

## 4. Critérios de Aceitação

1. Ao chamar `POST /api/v1/users/me/deactivate` com sessão válida e CSRF válido, a resposta retorna `204` e inclui cabeçalhos `Set-Cookie` expirando os cookies de acesso e refresh (`clearAuthenticationCookies`).
2. Ao chamar `POST /api/v1/auth/identify` para um usuário com status `INACTIVE`, a resposta retorna `403` com `error.code === "FORBIDDEN"`, `error.message === "Sua conta está inativa. Reative-a para continuar."` e `error.details` contendo `{ reason: "ACCOUNT_INACTIVE", inactivatedAt }`.
3. A suíte de testes unitários/rotas dos módulos `users` e `auth` cobre explicitamente ambos os comportamentos e passa sem regressões.
4. `yarn tsc --noEmit` não introduz novos erros em `src/` nem nos arquivos de teste alterados.
