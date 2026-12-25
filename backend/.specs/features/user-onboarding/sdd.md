# SDD — Onboarding Moderno Híbrido e Personalizado (`user-onboarding`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### 1.1. Enum e Tabela (`backend/prisma/schema.prisma`)

```prisma
enum OnboardingGoal {
  CONTROL_SPENDING
  TRACK_FIXED_BILLS
  SAVE_FOR_GOAL
  SHARED_GROUPS
}

model UserOnboarding {
  userId               String           @id @map("user_id") @db.Uuid
  primaryGoals         OnboardingGoal[] @default([]) @map("primary_goals")
  welcomeCompletedAt   DateTime?        @map("welcome_completed_at")
  tourCompletedAt      DateTime?        @map("tour_completed_at")
  checklistDismissedAt DateTime?        @map("checklist_dismissed_at")
  completedAt          DateTime?        @map("completed_at")
  createdAt            DateTime         @default(now()) @map("created_at")
  updatedAt            DateTime         @updatedAt @map("updated_at")
  user                 User             @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("user_onboardings")
}
```

Em `User`, adicionar a relação opcional 1:1: `onboarding UserOnboarding?`.

### 1.2. Migration SQL e Manutenção
- Criar enum `OnboardingGoal` e tabela `user_onboardings` de forma idempotente (`DO $$ ... END $$;` e `CREATE TABLE IF NOT EXISTS`) com FK `ON DELETE CASCADE` para `users(id)`.
- Criar `down.sql` correspondente.
- Atualizar `backend/prisma/scripts/database-maintenance.ts`:
  - Adicionar `"user_onboardings"` em `REQUIRED_TABLES` e em `RESET_TABLES` (antes de `"users"`);
  - Atualizar `backend/test/prisma/database-maintenance.test.ts`.

---

## 2. Arquitetura no Módulo `users` (`backend/src/modules/users/`)

Como o onboarding é um estado 1:1 do perfil do usuário autenticado (semelhante a `notification_preferences`), expor sob `/api/v1/users/me/onboarding` mantendo coesão e separação clara:

### 2.1. Enums e Interfaces
- `OnboardingGoal`: `CONTROL_SPENDING` | `TRACK_FIXED_BILLS` | `SAVE_FOR_GOAL` | `SHARED_GROUPS`
- `OnboardingStepKey`: `ACCOUNT_REGISTERED` | `FIRST_FINANCIAL_ACCOUNT` | `FIRST_TRANSACTION` | `FIRST_BUDGET` | `FIRST_RECURRING` | `FIRST_GOAL` | `FIRST_SOCIAL_GROUP`
- `OnboardingProgressCounts`:
  ```ts
  export interface OnboardingProgressCounts {
    accountsCount: number;
    transactionsCount: number;
    recurringCount: number;
    budgetsCount: number;
    goalsCount: number;
    groupsOrFriendsCount: number;
  }
  ```

### 2.2. Builder Puro de Checklist (`domain/services/onboarding-checklist.builder.ts`)
- Função pura `buildPersonalizedOnboardingChecklist(primaryGoals: OnboardingGoal[], counts: OnboardingProgressCounts)`:
  - Sempre retorna exatamente **5 passos** sem duplicatas:
    1. `ACCOUNT_REGISTERED` (`completed: true`)
    2. `FIRST_FINANCIAL_ACCOUNT` (`completed: counts.accountsCount > 0`, `actionHref: "/accounts"`)
    3. `FIRST_TRANSACTION` (`completed: counts.transactionsCount > 0`, `actionHref: "/transactions"`)
    4. Passo prioritário mapeado do 1º objetivo em `primaryGoals` (fallback `CONTROL_SPENDING` → `FIRST_BUDGET`), marcado com `highlighted: true`:
       - `CONTROL_SPENDING` → `FIRST_BUDGET` (`/budgets`)
       - `TRACK_FIXED_BILLS` → `FIRST_RECURRING` (`/recurring-transactions`)
       - `SAVE_FOR_GOAL` → `FIRST_GOAL` (`/goals`)
       - `SHARED_GROUPS` → `FIRST_SOCIAL_GROUP` (`/groups`)
    5. Passo complementar mapeado do 2º objetivo distinto em `primaryGoals` ou da ordem de complemento padrão (`[FIRST_RECURRING, FIRST_GOAL, FIRST_BUDGET, FIRST_SOCIAL_GROUP]`, escolhendo o primeiro ainda não incluído no passo 4).
  - Calcula `completedCount`, `totalCount` (`5`) e `progressPercent` (`Math.round((completedCount / totalCount) * 100)`).

### 2.3. Repositório (`PrismaUserOnboardingRepository`)
- `findByUserId(userId)`: busca `user_onboardings` por `userId`.
- `upsertPatch(userId, patch)`: faz `upsert` atômico aplicando apenas os campos alterados.
- `getUserProgressCounts(userId)`: executa em paralelo (`Promise.all`) 6 consultas leves (`count` com `take: 1` ou `findFirst` selecionando apenas `id` — ainda mais rápido que `COUNT(*)` total!):
  - `account.findFirst({ where: { userId }, select: { id: true } })`
  - `transaction.findFirst({ where: { userId, deletedAt: null }, select: { id: true } })`
  - `recurringTransaction.findFirst({ where: { userId, deletedAt: null }, select: { id: true } })`
  - `budget.findFirst({ where: { userId }, select: { id: true } })`
  - `goal.findFirst({ where: { userId }, select: { id: true } })`
  - `groupMember.findFirst({ where: { userId, status: "ACCEPTED" }, select: { id: true } })` + `friendship.findFirst({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }], status: { in: ["PENDING", "ACCEPTED"] } }, select: { id: true } })`
  > Usar `findFirst({ select: { id: true } })` evita varrer tabelas grandes e aproveita todos os índices `userId` existentes!

### 2.4. Serviço (`UserOnboardingService`)
- `getMyOnboarding(userId)`:
  1. Busca `record` e `counts` em paralelo.
  2. Detecta `isVeteranUser = record === null && (counts.accountsCount > 0 || counts.transactionsCount > 0)`.
  3. Monta o checklist personalizado via `buildPersonalizedOnboardingChecklist`.
  4. Se `!isVeteranUser`, `record !== null` e `completedCount === totalCount && record.completedAt === null`: persiste `completedAt = now` (melhor esforço / idempotente) para registrar conclusão.
  5. Calcula flags derivadas:
     - `shouldShowWelcome = !isVeteranUser && record?.welcomeCompletedAt == null`
     - `shouldShowChecklist = !isVeteranUser && record?.checklistDismissedAt == null && !(record?.completedAt != null && !justCompleted)` *(ou retorna `completedAt` e `checklistDismissedAt` para o frontend decidir exibir celebração única enquanto `checklistDismissedAt === null`)* — regra clara:
       - `shouldShowChecklist`: `false` se `isVeteranUser` (a menos que tenha pedido `restoreChecklist` salvando `record`), `false` se `checklistDismissedAt !== null`, `true` caso contrário (inclusive quando `progressPercent === 100` até o usuário clicar em "Concluir e ocultar" ou dispensar, permitindo ver a celebração!).
- `updateMyOnboarding(userId, input)`:
  - Schema Zod `.strict()` (`updateUserOnboardingSchema`):
    ```ts
    {
      primaryGoals?: OnboardingGoal[] (unique, max 4),
      markWelcomeCompleted?: boolean,
      markTourCompleted?: boolean,
      dismissChecklist?: boolean,
      restoreChecklist?: boolean,
      resetTour?: boolean,
    }
    ```
  - Rejeita body vazio (`400`).
  - Traduz flags booleanas para timestamps no banco (`now` ou `null` quando `restoreChecklist: true` / `resetTour: true`) e retorna o DTO completo atualizado via `getMyOnboarding(userId)`.

---

## 3. Contratos HTTP e OpenAPI 3.1

Em `backend/src/modules/users/presentation/routes/users.routes.ts`:
- `GET /api/v1/users/me/onboarding` (`authenticate`) → `200 OK`
- `PATCH /api/v1/users/me/onboarding` (`authenticate`, `validateCsrf`) → `200 OK`

DTO de resposta (`UserOnboardingResponseDto`):
```ts
{
  primaryGoals: OnboardingGoal[];
  welcomeCompletedAt: string | null;
  tourCompletedAt: string | null;
  checklistDismissedAt: string | null;
  completedAt: string | null;
  isVeteranUser: boolean;
  shouldShowWelcome: boolean;
  shouldShowChecklist: boolean;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  steps: Array<{
    key: OnboardingStepKey;
    title: string;
    description: string;
    actionLabel: string;
    actionHref: string;
    completed: boolean;
    highlighted: boolean;
  }>;
}
```

Atualizar `backend/src/shared/presentation/docs/paths/users.paths.ts` e `backend/test/docs/swagger.routes.test.ts` (adicionando as 2 novas operações).

---

## 4. Plano de Testes (Backend)

1. **`test/users/onboarding-checklist.builder.test.ts`:**
   - Verifica personalização determinística dos passos 4 e 5 para cada um dos 4 objetivos (individual e múltiplo), sem duplicação de chaves e cálculo exato de `progressPercent`.
2. **`test/users/user-onboarding.service.test.ts`:**
   - Novo usuário sem registros → `shouldShowWelcome: true`, `shouldShowChecklist: true`, `1/5` (`20%`);
   - Usuário antigo com conta/transação prévia e sem linha em `user_onboardings` → `isVeteranUser: true`, `shouldShowWelcome: false`;
   - Atualização de `primaryGoals`, `markWelcomeCompleted`, `markTourCompleted`, `dismissChecklist`, `restoreChecklist`, `resetTour`;
   - Auto-preenchimento de `completedAt` quando `5/5` concluídos.
3. **`test/users/user-onboarding.routes.test.ts`:**
   - Autenticação, CSRF no `PATCH`, Zod `.strict()` rejeitando campos extras/body vazio (`400`) e retorno `200`.
4. **Atualização:** `test/prisma/database-maintenance.test.ts` e `test/docs/swagger.routes.test.ts`.
