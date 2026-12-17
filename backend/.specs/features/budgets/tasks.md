# Tasks — Módulo de orçamentos por categoria (`budgets`)

## 1. Banco de dados e Prisma (`backend/`)

- [x] Adicionar model `Budget` e relações em `User` e `Category` no `backend/prisma/schema.prisma`.
- [x] Criar migration `create_budgets_table` (com `migration.sql` e `down.sql`), incluindo `UNIQUE(user_id, category_id, year, month)`, `CHECK` constraints (`year`, `month`, `limit_amount > 0`), índices e `ON DELETE CASCADE` em `user_id` e `category_id`.
- [x] Incluir `"budgets"` em `REQUIRED_TABLES` e `RESET_TABLES` (antes de `"categories"` e `"users"`) em `backend/prisma/scripts/database-maintenance.ts` e atualizar `backend/test/prisma/database-maintenance.test.ts`.
- [x] Executar `yarn prisma:validate` e `yarn prisma:generate` (`yarn prisma:apply` somente após autorização no ambiente alvo).

## 2. Domínio, Aplicação e Logging (`backend/src/modules/budgets/` e `shared/`)

- [x] Registrar `"budgets"`, eventos `budgets.*` e `budgetId` em `app-logger.ts` e `log-sanitizer.ts`.
- [x] Criar `domain/enums/budget.enums.ts` e `domain/interfaces/budget.interfaces.ts`.
- [x] Criar entidade `Budget` (`domain/entities/budget.entity.ts`) com validações (`year`, `month`, `limitAmount`, `notes`), `updateDetails` (apenas `limitAmount` e `notes`) e função pura `calculateBudgetMetrics` (limiar fixo `80%`).
- [x] Definir interface `IBudgetRepository` em arquivo próprio (`domain/interfaces/budget-repository.interface.ts`).
- [x] Criar DTOs, mapper e `BudgetsService` (`listBudgets`, `getBudgetById`, `createBudget`, `copyPreviousMonthBudgets`, `updateBudget`, `deleteBudget`), integrando com `CategoriesService`.

## 3. Infraestrutura, HTTP e Extensão em `categories` (`backend/`)

- [x] Implementar `PrismaBudgetRepository` usando `transaction.groupBy` para agregação de `CONFIRMED` e `PENDING` sem N+1 queries e mapeamento dedicado para `P2002`, `P2003` e `P2025`.
- [x] Criar schemas Zod (`.strict()`), `BudgetsController` e `createBudgetsRouter` protegidos por `authenticate` e `validateCsrf`, registrando `/api/v1/budgets` em `app.ts` e `compositon-root.ts`.
- [x] Estender `categories` com `GET /api/v1/categories/:categoryId/deletion-impact` retornando `linkedTransactionsCount`, `linkedBudgetsCount`, `linkedActiveRecurringCount` e `canDelete`.

## 4. Testes no Backend (`backend/test/budgets/` e `backend/test/categories/`)

- [x] Criar `budget.entity.test.ts` cobrindo criação, normalização de `notes`, limites IEEE-754 de `limitAmount`, `updateDetails`, e `calculateBudgetMetrics` (`ON_TRACK`, limite exato `80%` → `WARNING`, `100%` → `EXCEEDED`, `remainingAmount` negativo, `pendingAmount` separado).
- [x] Criar `budgets.service.test.ts` cobrindo CRUD, categoria inativa (`409`), duplicidade (`409`), `copyPreviousMonthBudgets` (virada de ano `01/2027 <- 12/2026`, filtro de categorias inativas, não sobrescrever existentes), anti-IDOR e mapeamento Prisma.
- [x] Criar `budgets.routes.test.ts` cobrindo autenticação (`401`), CSRF (`403`), `.strict()` rejeitando `categoryId`/`year`/`month` no `PATCH` (`400`), fluxo completo HTTP e anti-IDOR.
- [x] Adicionar testes para `GET /api/v1/categories/:categoryId/deletion-impact` em `backend/test/categories/`.

## 5. Verificação

- [x] Executar `yarn prisma:validate`, `yarn prisma:generate` e suíte de testes (`budgets`, `categories`, `transactions`, `prisma` — 45/45 aprovados) no backend sem falhas.
- [x] Validar `yarn lint`, `yarn tsc --noEmit` e `yarn build` no frontend sem erros nem warnings.
