# Feature Backend — Módulo de Administração (`admin-module`)

> **Status da spec:** Aprovada para implementação bloco a bloco.
> **Branch:** `feat/admin-module`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-admin-module`

## 1. Objetivo

Construir o módulo completo de administração do **Minha Carteira** sob `/api/v1/admin/*`, garantindo operação, governança, rastreamento centralizado e por entidade de falhas operacionais, controle de lançamento por convites, gestão segura de usuários e categorias padrão e trilha de auditoria administrativa, preservando integralmente a privacidade dos dados financeiros individuais (sem expor saldos ou extratos de usuários).

---

## 2. Escopo e Regras de Negócio

### 2.1. Controle de Acesso Administrativo (`requireAdmin`)
- Toda rota `/api/v1/admin/*` exige autenticação (`authenticate`) + verificação estrita de papel (`role === UserRole.ADMIN`, via middleware reutilizável `requireAdmin`), retornando `403 Forbidden` para usuários comuns.
- Todas as rotas mutáveis (`POST`, `PATCH`, `PUT`, `DELETE`) exigem `validateCsrf`.
- O endpoint `GET /api/v1/auth/me` (ou o payload retornado na checagem de sessão usada pelo proxy frontend) deve garantir que o `proxy.ts` consiga verificar o `role` do usuário ao acessar `/admin/*`.

### 2.2. Desativação de Usuários por Origem (`SELF` vs. `ADMIN`)
- Diferenciar na tabela `users` quem desativou a conta:
  - `deactivatedByType` (`UserDeactivationSource`: `SELF` | `ADMIN`, `null` quando ativa);
  - `deactivatedByUserId` (`UUID?`, FK → `users(id)` `ON DELETE SET NULL`);
  - `deactivationReason` (`VARCHAR(300)?`).
- **Auto-desativação (`POST /api/v1/users/me/deactivate`):** grava `deactivatedByType = SELF`, `deactivatedByUserId = userId`, `deactivationReason = null` e revoga tokens com `USER_DEACTIVATED`.
- **Desativação/Suspensão por Admin (`POST /api/v1/admin/users/:userId/deactivate`):**
  - Bloqueia auto-desativação (`targetUserId === actorUserId` → `409 Conflict`);
  - Bloqueia desativar o **último `ADMIN` ativo** do sistema (`409 Conflict`);
  - Grava `status = INACTIVE`, `inactivatedAt = now()`, `deactivatedByType = ADMIN`, `deactivatedByUserId = actorUserId` e `deactivationReason` (opcional, até 300 chars);
  - Revoga imediatamente todos os `refresh_tokens` ativos com `RefreshTokenRevokeReason.ADMINISTRATIVE_ACTION`.
- **Bloqueio de auto-reativação (sem bypass):**
  - `POST /api/v1/auth/identify`: contas com `status = INACTIVE` e `deactivatedByType = ADMIN` retornam `403 Forbidden` com `details: { reason: "ACCOUNT_SUSPENDED_BY_ADMIN", inactivatedAt }` em qualquer ambiente (preservando `ACCOUNT_INACTIVE` apenas para `SELF` / legado `null`);
  - `POST /api/v1/auth/account-reactivation`: quando a conta tiver `deactivatedByType = ADMIN`, **não cria desafio nem envia e-mail** (responde `202` neutro para não vazar status);
  - `POST /api/v1/auth/account-reactivation/confirm`: se a conta tiver `deactivatedByType = ADMIN`, rejeita com `403 Forbidden`;
- **Proteção no cron de expurgo (`PurgeInactiveAccountsService`):**
  - Contas com `deactivatedByType = ADMIN` **nunca** são selecionadas nem excluídas pelo expurgo automático de 30 dias. Apenas contas `INACTIVE` com `deactivatedByType = SELF` ou legado `null` continuam elegíveis.
- **Reativação por Admin (`POST /api/v1/admin/users/:userId/reactivate`):**
  - Restaura `status = ACTIVE` e limpa `inactivatedAt`, `deactivatedByType`, `deactivatedByUserId` e `deactivationReason`.

### 2.3. Rastreamento Híbrido de Falhas Operacionais
- **Saúde em `recurring_transactions`:** adicionar `lastProcessedAt`, `lastErrorAt`, `lastErrorMessage` (`VARCHAR(500)?`) e `consecutiveFailures` (`INT DEFAULT 0`):
  - Sucesso no processamento grava `lastProcessedAt = now`, zera `consecutiveFailures = 0`, `lastErrorAt = null` e `lastErrorMessage = null`;
  - Falha incrementa `consecutiveFailures`, grava `lastErrorAt = now` e `lastErrorMessage` sanitizado.
- **Tabela centralizada `operational_failures`:**
  - `source`: `EMAIL` | `NOTIFICATION` | `RECURRING_PROCESSING` | `ACCOUNT_PURGE`;
  - `severity`: `WARNING` | `ERROR`;
  - `operation`, `userId?`, `entityType?`, `entityId?`, `errorCode?`, `errorMessage`, `metadata` sanitizado (nunca conter senhas, tokens, códigos MFA ou headers);
  - Controle de resolução: `resolvedAt`, `resolvedByUserId`, `resolutionNote`.
- **Instrumentação best-effort (`OperationalFailureRecorder`):**
  - Plugado em `ResendEmailProvider`, `NotificationsService` / emissão best-effort, `ProcessDueRecurringTransactionsService` e `PurgeInactiveAccountsService`;
  - Nunca pode lançar exceção que derrube o fluxo principal.

### 2.4. Funcionalidades Administrativas Completas
1. **Visão Geral (`GET /api/v1/admin/overview`):** contadores agregados de usuários, acesso/convites, falhas abertas por origem, saúde de recorrências e categorias padrão (zero saldos ou extratos financeiros privados).
2. **Configurações de Lançamento & Convites:** `GET /api/v1/admin/settings`, `PATCH /api/v1/admin/settings/invite-only`, `GET /api/v1/admin/invites`, `POST /api/v1/admin/invites`, `POST /api/v1/admin/invites/:inviteId/resend`, `POST /api/v1/admin/invites/:inviteId/revoke`.
3. **Gestão de Usuários & Capabilities:** `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:userId`, `POST /api/v1/admin/users/:userId/deactivate`, `POST /api/v1/admin/users/:userId/reactivate`, `POST /api/v1/admin/users/:userId/revoke-sessions`, `PATCH /api/v1/admin/users/:userId/capabilities`.
4. **Central de Falhas & Operação de Jobs:** `GET /api/v1/admin/failures`, `GET /api/v1/admin/failures/:failureId`, `PATCH /api/v1/admin/failures/:failureId/resolve`, `PATCH /api/v1/admin/failures/:failureId/reopen`, `GET /api/v1/admin/recurring-health`, `POST /api/v1/admin/jobs/recurring/run`, `POST /api/v1/admin/jobs/purge-inactive/run` (com trava anti-reentrância retornando `409 Conflict` se já houver execução em andamento).
5. **Categorias Padrão (`isDefault = true`):** `GET /api/v1/admin/default-categories`, `POST /api/v1/admin/default-categories`, `PATCH /api/v1/admin/default-categories/:categoryId`, `PATCH /api/v1/admin/default-categories/:categoryId/status` (sem exclusão física).
6. **Auditoria Administrativa (`admin_audit_logs`):** toda ação mutável acima grava log em `admin_audit_logs`, consultável via `GET /api/v1/admin/audit-logs`.

---

## 3. Critérios de Aceite

- [ ] Migration SQL idempotente + `down.sql` + `database-maintenance.ts` atualizados (`yarn prisma:validate` e `yarn prisma:generate` passando).
- [ ] Contas desativadas por admin bloqueiam auto-reativação em `identify`, `account-reactivation` e `account-reactivation/confirm` e **nunca** são expurgadas pelo cron de 30 dias.
- [ ] Falhas de e-mail, notificações, recorrências e expurgo são persistidas em `operational_failures` (sanitizadas, best-effort) e saúde de recorrências atualizada em `recurring_transactions`.
- [ ] Todos os 22 endpoints `/api/v1/admin/*` exigem `authenticate` + `requireAdmin` (+ `validateCsrf` em mutações), validam entrada com Zod `.strict()`, registram auditoria em mutações e estão documentados em OpenAPI 3.1 (`swagger.routes.test.ts`).
- [ ] Testes unitários e HTTP passando cobrindo autorização (`403`), regras de desativação/expurgo, instrumentação de falhas, jobs manuais com lock `409`, convites, categorias padrão e auditoria.
