# SDD — Módulo de Metas Individuais (`goals`)

## 1. Arquitetura do Módulo

Seguir a arquitetura modular em camadas do projeto (`backend/src/modules/goals/`):

- `domain/`:
  - `enums/goal.enums.ts` (`GoalStatus`)
  - `entities/goal.entity.ts` (`Goal` com `getProgressPercentage()` e `getRemainingAmount()`)
  - `entities/goal-contribution.entity.ts` (`GoalContribution`)
  - `interfaces/goal-repository.interface.ts` (`IGoalRepository`)
  - `interfaces/goal-contribution-repository.interface.ts` (`IGoalContributionRepository`)
- `application/`:
  - `dto/goal.dto.ts`
  - `services/goals.service.ts` (`GoalsService`)
- `infrastructure/`:
  - `repositories/prisma-goal.repository.ts`
  - `repositories/prisma-goal-contribution.repository.ts`
- `presentation/`:
  - `schemas/goal.schemas.ts`
  - `controllers/goals.controller.ts`
  - `routes/goals.routes.ts`
- `index.ts`

## 2. Modelagem Prisma (`backend/prisma/schema.prisma`)

```prisma
enum GoalStatus {
  ACTIVE
  PAUSED
  COMPLETED
}

model Goal {
  id            String     @id @default(uuid()) @db.Uuid
  userId        String     @map("user_id") @db.Uuid
  name          String     @db.VarChar(80)
  description   String?    @db.VarChar(255)
  color         String?    @db.VarChar(7)
  icon          String?    @db.VarChar(40)
  targetAmount  Decimal?   @map("target_amount") @db.Decimal(14, 2)
  currentAmount Decimal    @default(0) @map("current_amount") @db.Decimal(14, 2)
  targetDate    DateTime?  @map("target_date") @db.Date
  status        GoalStatus @default(ACTIVE)
  completedAt   DateTime?  @map("completed_at")
  createdAt     DateTime   @default(now()) @map("created_at")
  updatedAt     DateTime   @updatedAt @map("updated_at")

  user          User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  contributions GoalContribution[]

  @@index([userId, status])
  @@index([userId, targetDate])
  @@map("goals")
}

model GoalContribution {
  id            String   @id @default(uuid()) @db.Uuid
  goalId        String   @map("goal_id") @db.Uuid
  userId        String   @map("user_id") @db.Uuid
  accountId     String   @map("account_id") @db.Uuid
  transactionId String   @unique @map("transaction_id") @db.Uuid
  amount        Decimal  @db.Decimal(14, 2)
  description   String?  @db.VarChar(160)
  contributedAt DateTime @default(now()) @map("contributed_at")
  createdAt     DateTime @default(now()) @map("created_at")

  goal        Goal        @relation(fields: [goalId], references: [id], onDelete: Cascade)
  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  account     Account     @relation(fields: [accountId], references: [id], onDelete: Restrict)
  transaction Transaction @relation(fields: [transactionId], references: [id], onDelete: Restrict)

  @@index([goalId, contributedAt])
  @@index([userId, contributedAt])
  @@map("goal_contributions")
}
```

Relações inversas necessárias:
- `User`: `goals Goal[]`, `goalContributions GoalContribution[]`
- `Account`: `goalContributions GoalContribution[]`
- `Transaction`: `goalContribution GoalContribution?`

## 3. Contratos HTTP (`/api/v1/goals`)

Todas as rotas exigem autenticação (`createAuthenticationMiddleware`) e rotas mutáveis exigem CSRF (`createCsrfValidationMiddleware`). Respostas seguem `{ data, meta? }` via `sendSuccess`, `sendCreated`, `sendNoContent`.

| Método & Rota | Ação | Validação / Query | Resposta |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/goals` | Criar meta | `createGoalSchema` | `201 Created` (`GoalSummaryDto`) |
| `GET /api/v1/goals` | Listar metas do usuário | `parsePagination`, `status?` | `200 OK` (`GoalSummaryDto[]`, `PaginationMeta`) |
| `GET /api/v1/goals/:goalId` | Detalhar meta | `goalIdParamSchema` | `200 OK` (`GoalDetailDto`) |
| `PATCH /api/v1/goals/:goalId` | Editar meta / alterar status | `goalIdParamSchema`, `updateGoalSchema` | `200 OK` (`GoalSummaryDto`) |
| `DELETE /api/v1/goals/:goalId` | Excluir meta e histórico de contribuições | `goalIdParamSchema` | `204 No Content` |
| `POST /api/v1/goals/:goalId/contributions` | Registrar contribuição | `goalIdParamSchema`, `createGoalContributionSchema` | `201 Created` (`GoalContributionDto` + estado atualizado da meta) |
| `GET /api/v1/goals/:goalId/contributions` | Listar contribuições + série para gráfico | `goalIdParamSchema`, `parsePagination` | `200 OK` (`GoalContributionsResponseDto`, `PaginationMeta`) |

## 4. Regras de Validação e Domínio

### 4.1 Validação monetária (`moneyAmountSchema`)
- `z.number({ message: "Informe um valor numérico válido." }).positive("O valor deve ser maior que zero.")`
- Precisão máxima de 2 casas decimais sem erro de ponto flutuante:
  `Math.abs(val * 100 - Math.round(val * 100)) < 1e-6`

### 4.2 Campos visuais
- `color`: `z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Informe uma cor hexadecimal válida (#RRGGBB).").nullable().optional()`
- `icon`: `z.string().trim().min(1).max(40).nullable().optional()`

### 4.3 Regras de transição de status e `targetAmount` no `updateGoal`
Ao receber `PATCH /api/v1/goals/:goalId`:
1. Buscar a meta por `id` e `userId` (`404` se não existir ou pertencer a outro usuário).
2. Determinar se a meta **já estava batida** antes da edição:
   `wasTargetReached = existing.status === GoalStatus.COMPLETED || (existing.targetAmount !== null && existing.currentAmount >= existing.targetAmount)`
3. **Caso de reabertura (`existing.status === COMPLETED` e `params.status === ACTIVE`) ou edição de meta já batida:**
   - Se `wasTargetReached` e o usuário estiver reabrindo para `ACTIVE`:
     - Deve possuir um `effectiveTargetAmount` final (`params.targetAmount !== undefined ? params.targetAmount : existing.targetAmount`).
     - Se `effectiveTargetAmount !== null && effectiveTargetAmount <= existing.currentAmount`, lançar `AppError(400, VALIDATION_ERROR, "Para reabrir uma meta já atingida, defina um valor-alvo maior que o valor acumulado.")`.
   - Ao reabrir (`ACTIVE`), definir `completedAt = null`.
4. **Caso de edição de `targetAmount` em meta ainda não batida:**
   - Permite definir `targetAmount` maior ou menor que o anterior (ou `null` para remover o valor-alvo).
   - Se `effectiveTargetAmount !== null && effectiveTargetAmount <= existing.currentAmount` e o status resultante não for `PAUSED`:
     - Marcar automaticamente `status = GoalStatus.COMPLETED` e `completedAt = now()`.
5. **Pausar / Concluir manualmente:**
   - `PAUSED`: permitida a partir de `ACTIVE` (mantém `completedAt = null`).
   - `COMPLETED`: define `completedAt = now()`.

### 4.4 Fluxo transacional de contribuição (`recordContributionWithTransaction`)
Dentro de `prisma.$transaction`:
1. Verificar que a meta existe, pertence ao `userId` e está `status = "ACTIVE"` (`409` caso esteja `PAUSED` ou `COMPLETED`).
2. Debitar `Account.currentBalance` atomicamente (`where: { id: accountId, userId, status: "ACTIVE", currentBalance: { gte: amount } }`); se `count === 0`, lançar `409 Conflict` (`"Conta ativa não encontrada ou saldo insuficiente para esta contribuição."`).
3. Criar `Transaction` (`type = "EXPENSE"`, `status = "CONFIRMED"`, `categoryId = null`, `description = "Contribuição para meta: <goal.name>"`).
4. Criar `GoalContribution` vinculada à `goalId`, `accountId` e `transactionId`.
5. Atualizar `Goal.currentAmount` com `increment: amount`.
6. Verificar o novo `currentAmount` retornado: se `goal.targetAmount !== null && newCurrentAmount >= goal.targetAmount`, atualizar na mesma transação `status = "COMPLETED"` e `completedAt = new Date()`.

## 5. Registro na Aplicação

- Instanciar repositórios e `GoalsService` em `backend/src/app/compositon-root.ts` (ou `composition-root`).
- Montar `app.use("/api/v1/goals", createGoalsRouter(...))` em `backend/src/app/app.ts`.
