# SDD — Módulo de Notificações In-App e Preferências — Backend

## 1. Modelagem Prisma (`backend/prisma/schema.prisma`)

Adicionar enums e modelos:
```prisma
enum NotificationCategory {
  SOCIAL
  GOALS_GROUPS
  FINANCE
  SECURITY
}

enum NotificationType {
  FRIEND_REQUEST_RECEIVED
  FRIEND_REQUEST_ACCEPTED
  GROUP_INVITE_RECEIVED
  GROUP_CONTRIBUTION_RECEIVED
  GOAL_DEADLINE_APPROACHING
  GROUP_DEADLINE_APPROACHING
  GOAL_COMPLETED
  CONTRIBUTION_REVERSED
  BUDGET_WARNING_80
  BUDGET_EXCEEDED_100
  TRANSACTION_PENDING_DUE
  PASSWORD_CHANGED
}

model Notification {
  id             String               @id @default(uuid()) @db.Uuid
  userId         String               @map("user_id") @db.Uuid
  category       NotificationCategory
  type           NotificationType
  title          String               @db.VarChar(120)
  message        String               @db.VarChar(400)
  actionUrl      String?              @map("action_url") @db.VarChar(255)
  actionType     String?              @map("action_type") @db.VarChar(40)
  actionEntityId String?              @map("action_entity_id") @db.Uuid
  actionResolved Boolean              @default(false) @map("action_resolved")
  metadata       Json?
  dedupeKey      String?              @map("dedupe_key") @db.VarChar(160)
  readAt         DateTime?            @map("read_at")
  createdAt      DateTime             @default(now()) @map("created_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, dedupeKey])
  @@index([userId, createdAt(sort: Desc)])
  @@index([userId, readAt])
  @@index([userId, actionType, actionEntityId])
  @@map("notifications")
}

model NotificationPreference {
  userId             String   @id @map("user_id") @db.Uuid
  socialEnabled      Boolean  @default(true) @map("social_enabled")
  goalsGroupsEnabled Boolean  @default(true) @map("goals_groups_enabled")
  financeEnabled     Boolean  @default(true) @map("finance_enabled")
  securityEnabled    Boolean  @default(true) @map("security_enabled")
  updatedAt          DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("notification_preferences")
}
```
E adicionar em `model User`:
```prisma
  notifications          Notification[]
  notificationPreference NotificationPreference?
```
E atualizar `RESET_TABLES` em `backend/prisma/scripts/reset/database-maintenance.ts` (se aplicável, seguindo ordem de FK) para incluir `notifications` e `notification_preferences`.

## 2. Estrutura do Módulo `backend/src/modules/notifications/`

- `domain/enums/notification.enums.ts` — `NotificationCategory`, `NotificationType`, `NotificationActionType` (`FRIEND_REQUEST`, `GROUP_INVITE`).
- `domain/entities/notification.entity.ts` — entidade `Notification` e `NotificationPreference`.
- `domain/interfaces/notification-repository.interface.ts` — interface `INotificationRepository`:
  - `create(input)` (tratando conflito `P2002` de `dedupeKey` de forma idempotente retornando `null`)
  - `createManyIgnoreDuplicates(inputs)` (`createMany({ skipDuplicates: true })`)
  - `listByUser({ userId, unreadOnly, offset, limit })` → `{ items, total, unreadCount }`
  - `markAsRead(id, userId, readAt)` → `Notification | null`
  - `markAllAsRead(userId, readAt)` → `number`
  - `deleteByIdAndUser(id, userId)` → `boolean`
  - `resolveActionNotifications({ userId, actionType, actionEntityId, resolvedAt })` → `number`
  - `getPreferences(userId)` → `NotificationPreference` (retorna defaults tudo `true` se não existir)
  - `upsertPreferences(userId, patch)` → `NotificationPreference`
  - Consultas para avaliação sob demanda (`INotificationTimeSourceRepository` ou métodos no repositório Prisma):
    - `findGoalsWithUpcomingDeadline(userId, maxTargetDate)`
    - `findGroupsWithUpcomingDeadline(userId, maxTargetDate)`
    - `findPendingTransactionsDueUpTo(userId, todayDate)`
    - `findBudgetUsageForCategoryAndCompetence(userId, categoryId, year, month)`
- `domain/services/deadline-tier.calculator.ts` — função pura calculando dias civis (`Date.UTC`) e faixa (`overdue`, `today`, `7d`, `15d`, `30d`, `null`).
- `application/dto/notification.dto.ts` — `NotificationDto`, `NotificationListResponseDto`, `NotificationPreferencesDto`, `EmitNotificationInput`.
- `application/services/notifications.service.ts` — `NotificationsService`:
  - `emit(input)`: checa preferência da categoria; persiste ignorando duplicata de `dedupeKey`; captura erros com `logger.warn`.
  - `emitMany(inputs)`: filtra por preferência de cada destinatário e persiste em lote com `skipDuplicates`.
  - `resolveAction(params)`: marca `actionResolved = true` e `readAt = now` (se ainda nulo) para convites já respondidos.
  - `evaluateTimeBasedNotifications(userId, now?)`: aplica cooldown em memória de `5 * 60 * 1000` ms por `userId` (com `Map` limitado a ex. 5.000 chaves para evitar crescimento ilimitado); consulta preferências uma vez e só executa as queries das categorias habilitadas (`goalsGroupsEnabled` e/ou `financeEnabled`).
  - `checkBudgetThresholdsForExpense(params: { userId, categoryId, transactionDate })`: calcula competência (`year`/`month`) e uso do orçamento da categoria; se `>= 100%` emite `BUDGET_EXCEEDED_100` (`budget:100:<budgetId>`), senão se `>= 80%` emite `BUDGET_WARNING_80` (`budget:80:<budgetId>`).
  - `listNotifications`, `markAsRead`, `markAllAsRead`, `deleteNotification`, `getPreferences`, `updatePreferences`.
- `infrastructure/repositories/prisma-notification.repository.ts`
- `presentation/schemas/notification.schemas.ts` (Zod `.strict()`)
- `presentation/controllers/notifications.controller.ts`
- `presentation/routes/notifications.routes.ts`
- `index.ts`

## 3. Pontos de Integração no Backend Existente

1. **Composition Root & App (`compositon-root.ts`, `app.ts`, `app-logger.ts`):**
   - Registrar `notificationsRouter` em `/api/v1/notifications`.
   - Adicionar eventos de log `"notifications.emit-failed"`, `"notifications.time-eval-failed"`, `"notifications.preferences.updated"` em `app-logger.ts`.
   - Injetar `notificationsService` (como dependência opcional) em: `FriendshipsService`, `GroupsService`, `GoalsService`, `TransactionsService` e `AuthService`.
2. **Gatilhos integrados (sem quebrar construtores existentes):**
   - `FriendshipsService`: `sendRequest` (convite ou aceite automático), `acceptRequest` (notifica solicitante + resolve convite do destinatário), `declineRequest` (resolve convite).
   - `GroupsService`: `createGroup`, `createGroupFromGoal`, `inviteFriend` (notifica convidados), `acceptInvite`/`declineInvite` (resolve convite), `contribute` (notifica demais membros `ACCEPTED`).
   - `GoalsService`: `contribute` e `updateGoal` (quando transita para `COMPLETED`).
   - `TransactionsService`: `createTransaction` (`EXPENSE` + `CONFIRMED` + `categoryId` → checa orçamento), `confirmTransaction` (`EXPENSE` + `categoryId` → checa orçamento), `deleteTransaction` (antes do `softDelete`, consulta `findDeletionImpact`; após sucesso, se vinculado a meta/grupo, emite `CONTRIBUTION_REVERSED`).
   - `AuthService`: `confirmPasswordReset` (capturar `subjectId` junto com `email` no retorno da transação e emitir `PASSWORD_CHANGED`).
3. **OpenAPI (`backend/src/shared/presentation/docs/`):**
   - Criar `paths/notifications.paths.ts` com as 6 rotas, adicionar schemas `Notification` e `NotificationPreferences` em `openapi-document.ts` e atualizar `swagger.routes.test.ts`.
