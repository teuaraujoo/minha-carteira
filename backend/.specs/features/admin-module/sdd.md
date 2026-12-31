# SDD — Módulo de Administração (`admin-module`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### 1.1. Enums Novos (`backend/prisma/schema.prisma`)

```prisma
enum UserDeactivationSource {
  SELF
  ADMIN
}

enum OperationalFailureSource {
  EMAIL
  NOTIFICATION
  RECURRING_PROCESSING
  ACCOUNT_PURGE
}

enum OperationalFailureSeverity {
  WARNING
  ERROR
}

enum AdminAuditAction {
  USER_DEACTIVATED
  USER_REACTIVATED
  USER_SESSIONS_REVOKED
  USER_CAPABILITIES_UPDATED
  SYSTEM_SETTING_UPDATED
  INVITE_CREATED
  INVITE_RESENT
  INVITE_REVOKED
  FAILURE_RESOLVED
  FAILURE_REOPENED
  JOB_RECURRING_TRIGGERED
  JOB_PURGE_TRIGGERED
  DEFAULT_CATEGORY_CREATED
  DEFAULT_CATEGORY_UPDATED
  DEFAULT_CATEGORY_STATUS_CHANGED
}
```

### 1.2. Alterações em Modelos Existentes
- **`User` (`users`):**
  - `deactivatedByType UserDeactivationSource? @map("deactivated_by_type")`
  - `deactivatedByUserId String? @map("deactivated_by_user_id") @db.Uuid`
  - `deactivationReason String? @map("deactivation_reason") @db.VarChar(300)`
  - Relações self-reference `deactivatedBy User? @relation("UserDeactivatedBy", fields: [deactivatedByUserId], references: [id], onDelete: SetNull)` e `deactivatedUsers User[] @relation("UserDeactivatedBy")`
  - Relações com `OperationalFailure` (`operationalFailures`, `resolvedOperationalFailures`) e `AdminAuditLog` (`adminAuditLogs`)
  - Índice: `@@index([status, deactivatedByType, inactivatedAt])`
- **`RecurringTransaction` (`recurring_transactions`):**
  - `lastProcessedAt DateTime? @map("last_processed_at")`
  - `lastErrorAt DateTime? @map("last_error_at")`
  - `lastErrorMessage String? @map("last_error_message") @db.VarChar(500)`
  - `consecutiveFailures Int @default(0) @map("consecutive_failures")`
  - Índice parcial: `@@index([lastErrorAt(sort: Desc), id], map: "idx_recurring_transactions_failing", where: raw("((last_error_at IS NOT NULL) AND (deleted_at IS NULL))"))`

### 1.3. Tabelas Novas
- **`OperationalFailure` (`operational_failures`):**
  - `id` (`UUID` PK), `source` (`OperationalFailureSource`), `severity` (`OperationalFailureSeverity` default `ERROR`), `operation` (`VarChar(80)`), `userId` (`UUID?` FK `ON DELETE SET NULL`), `entityType` (`VarChar(50)?`), `entityId` (`UUID?`), `errorCode` (`VarChar(80)?`), `errorMessage` (`VarChar(500)`), `metadata` (`Json?`), `resolvedAt` (`DateTime?`), `resolvedByUserId` (`UUID?` FK `ON DELETE SET NULL`), `resolutionNote` (`VarChar(300)?`), `createdAt` (`DateTime` default `now()`)
  - Índices: `@@index([resolvedAt, createdAt(sort: Desc)])`, `@@index([source, resolvedAt, createdAt(sort: Desc)])`, `@@index([userId, createdAt(sort: Desc)])`, `@@index([entityType, entityId])`
- **`AdminAuditLog` (`admin_audit_logs`):**
  - `id` (`UUID` PK), `actorUserId` (`UUID?` FK `ON DELETE SET NULL`), `action` (`AdminAuditAction`), `targetType` (`VarChar(50)`), `targetId` (`VarChar(100)?`), `reason` (`VarChar(300)?`), `metadata` (`Json?`), `ipAddress` (`VarChar(64)?`), `createdAt` (`DateTime` default `now()`)
  - Índices: `@@index([createdAt(sort: Desc)])`, `@@index([actorUserId, createdAt(sort: Desc)])`, `@@index([action, createdAt(sort: Desc)])`, `@@index([targetType, targetId])`

### 1.4. Migration SQL e `database-maintenance.ts`
- Migration idempotente (`DO $$ ... END $$;`, `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) + `down.sql`.
- Backfill seguro na migration: `UPDATE "users" SET "deactivated_by_type" = 'SELF' WHERE "status" = 'INACTIVE' AND "deactivated_by_type" IS NULL;`.
- Atualizar `backend/prisma/scripts/database-maintenance.ts` e `backend/test/prisma/database-maintenance.test.ts` incluindo `"operational_failures"` e `"admin_audit_logs"` em `REQUIRED_TABLES` e em `RESET_TABLES` (antes de `"users"`).

---

## 2. Segurança, Middlewares e Integrações Existentes

### 2.1. `request.auth.role` e `requireAdmin`
- Estender a tipagem de `request.auth` para `{ userId: string; sessionId: string; role: UserRole }`.
- No `createAuthenticationMiddleware`, popular `request.auth = { userId: verified.userId, sessionId: verified.sessionId, role: user.role }`.
- Criar `backend/src/modules/auth/presentation/middlewares/require-admin.middleware.ts`: valida `request.auth?.role === UserRoles.ADMIN`, lançando `AppError(403, FORBIDDEN, "Acesso restrito a administradores.")` caso contrário.
- No `GET /api/v1/auth/me`, retornar `role` junto a `userId`/`sessionId` (mantendo total retrocompatibilidade) para o `proxy.ts` do Next.js verificar autorização em `/admin/*` sem segunda chamada ao backend.

### 2.2. Regras de Desativação, Auto-reativação e Expurgo
- **`UserService.deactivateMyAccount(userId)`:** atualiza `status = INACTIVE`, `inactivatedAt = now`, `deactivatedByType = SELF`, `deactivatedByUserId = userId`, `deactivationReason = null`.
- **`AuthService.identifyEmail`:** ao detectar usuário `INACTIVE`:
  - Se `user.deactivatedByType === "ADMIN"`, lança `AppError(403, FORBIDDEN, "Sua conta foi suspensa pela administração. Entre em contato com o suporte.", { reason: "ACCOUNT_SUSPENDED_BY_ADMIN", inactivatedAt })`.
  - Caso contrário (`SELF` ou `null`), mantém o comportamento atual (`reason: "ACCOUNT_INACTIVE"`).
  - Atualizar `isAccountAccessRestrictedAppError` em `auth.routes.ts` para incluir `"ACCOUNT_SUSPENDED_BY_ADMIN"`.
- **`AuthService.requestAccountReactivation`:** se o usuário for `INACTIVE` com `deactivatedByType === "ADMIN"`, retorna silenciosamente (mantendo `202` neutro) sem criar `Challenge` nem enviar e-mail.
- **`AuthService.confirmAccountReactivation`:** antes de reativar, verifica `user.deactivatedByType === "ADMIN"` e lança `403 Forbidden` (sem reativar a conta).
- **`PrismaInactiveAccountPurgeRepository.findInactiveUsersBatch`:** adiciona `NOT: { deactivatedByType: UserDeactivationSource.ADMIN }` no `where`, impedindo expurgo de contas desativadas por admin.

### 2.3. `OperationalFailureRecorder` (`backend/src/shared/application/observability/` ou `modules/admin/`)
- Contrato enxuto `IOperationalFailureRecorder`:
  ```ts
  export interface RecordOperationalFailureInput {
    source: OperationalFailureSource;
    severity?: OperationalFailureSeverity;
    operation: string;
    userId?: string | null;
    entityType?: string | null;
    entityId?: string | null;
    errorCode?: string | null;
    errorMessage: string;
    metadata?: Record<string, unknown> | null;
  }
  ```
- Implementação Prisma com sanitização obrigatória de `errorMessage` (truncado em 500 chars) e `metadata` (remove chaves sensíveis como `password`, `token`, `secret`, `code`, `cookie`, `authorization`, `resetUrl`, `reactivationUrl`), sempre protegida por `try/catch` (best-effort, logando warning se falhar).
- Pontos instrumentados:
  1. `ResendEmailProvider` (dependência opcional `failureRecorder`, recebendo `operation` de cada método `send*`);
  2. `NotificationsService` (falha ao criar/persistir notificação) + `ProcessDueRecurringTransactionsService.notifyGeneratedBestEffort`;
  3. `ProcessDueRecurringTransactionsService` (falha em `processSingleRule` + atualização de saúde em `recurring_transactions`: sucesso limpa erro/zera `consecutiveFailures` e grava `lastProcessedAt`; falha incrementa `consecutiveFailures` e grava `lastErrorAt`/`lastErrorMessage`);
  4. `PurgeInactiveAccountsService` (nos blocos `storage_deferred`, `db_failed` e `email_failed`).

---

## 3. Arquitetura do Módulo `backend/src/modules/admin/`

Seguir a mesma estrutura em camadas do repositório:
- `domain/enums/admin.enums.ts`
- `domain/interfaces/admin-repository.interface.ts`
- `application/dto/admin.dto.ts`
- `application/services/admin-audit.service.ts`
- `application/services/admin.service.ts`
- `infrastructure/repositories/prisma-admin.repository.ts`
- `infrastructure/repositories/prisma-operational-failure.repository.ts`
- `presentation/schemas/admin.schemas.ts` (todos `.strict()`)
- `presentation/controllers/admin.controller.ts`
- `presentation/routes/admin.routes.ts` (montado em `/api/v1/admin` no `compositon-root.ts` / `server.ts`)
- `index.ts`

### Trava de Concorrência para Disparos Manuais de Jobs
- Manter lock em memória compartilhado entre scheduler e disparo manual (`isRecurringJobRunning` / `isPurgeJobRunning`, reutilizando o lock existente ou wrapper `JobExecutionLock`): se já houver execução em andamento, retornar `409 Conflict` (*"Este processamento já está em execução. Aguarde a conclusão."*).

### OpenAPI 3.1
- Criar `backend/src/shared/presentation/docs/paths/admin.paths.ts` documentando todos os 22 endpoints sob tag `"Admin"` e registrar em `openapi-document.ts`, atualizando a contagem em `backend/test/docs/swagger.routes.test.ts`.

---

## 4. Plano de Blocos Backend

- **Bloco A (`T-BE-01`):** Schema Prisma, Migration idempotente + `down.sql`, `database-maintenance.ts`, `request.auth.role`, `requireAdmin` e `GET /api/v1/auth/me` retornando `role`.
- **Bloco B (`T-BE-02`):** `deactivatedByType` em `users`, bloqueio `ACCOUNT_SUSPENDED_BY_ADMIN` em `auth`, proteção no `PurgeInactiveAccountsService`, `OperationalFailureRecorder`, saúde de `recurring_transactions` e instrumentação nos 4 produtores + testes unitários.
- **Bloco C (`T-BE-03` e `T-BE-04`):** Módulo `admin/` completo (Overview, Settings/Invites, Users/Capabilities, Failures/RecurringHealth/Jobs, Default Categories, Audit), wiring no `compositon-root.ts`, OpenAPI (`admin.paths.ts`) e suíte completa de testes unitários/HTTP.
