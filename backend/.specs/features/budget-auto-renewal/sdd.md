# SDD Backend — Renovação Automática de Orçamentos (`budget-auto-renewal`)

## 1. Alterações no Schema e Migration (`backend/prisma/`)

### 1.1. `backend/prisma/schema.prisma`
Adicionar em `model Budget`:
```prisma
  autoRenew               Boolean  @default(false) @map("auto_renew")
  autoRenewedToCompetence String?  @map("auto_renewed_to_competence") @db.VarChar(7)
```
E índice:
```prisma
  @@index([autoRenew, autoRenewedToCompetence, year, month])
```

### 1.2. Migration SQL (`backend/prisma/migrations/20261231180000_add_budget_auto_renewal/`)
- **`migration.sql`:**
  - Envolto em `BEGIN; ... COMMIT;`;
  - `ALTER TABLE "budgets" ADD COLUMN IF NOT EXISTS "auto_renew" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS "auto_renewed_to_competence" VARCHAR(7);`
  - `CREATE INDEX IF NOT EXISTS "budgets_auto_renew_auto_renewed_to_competence_year_month_idx" ON "budgets"("auto_renew", "auto_renewed_to_competence", "year", "month");`
  - Registro idempotente em `_prisma_migrations` com `checksum` `'manual_sql_20261231180000_add_budget_auto_renewal'` (49 caracteres, respeitando `VARCHAR(64)`).
- **`down.sql`:**
  - Envolto em `BEGIN; ... COMMIT;`;
  - Remove o índice, remove as colunas `auto_renewed_to_competence` e `auto_renew` com `IF EXISTS`, e remove a entrada de `_prisma_migrations`.

---

## 2. Alterações no Módulo `backend/src/modules/budgets/`

### 2.1. Domínio (`domain/`)
- `domain/entities/budget.entity.ts`:
  - Adicionar `autoRenew: boolean` (padrão `false`) e `autoRenewedToCompetence: string | null` (padrão `null`) em `Budget`;
  - Expor `get autoRenew()` e `get autoRenewedToCompetence()`;
  - Atualizar `updateDetails` para aceitar `autoRenew?: boolean`;
  - Adicionar helpers puros `formatBudgetCompetence(year, month)` (`"YYYY-MM"`) e `getCurrentSaoPauloCompetence(now?: Date)` usando `Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" })`.
- `domain/interfaces/budget.interfaces.ts`:
  - Incluir `autoRenew` e `autoRenewedToCompetence` em `BudgetProps`, `CreateBudgetProps` (`autoRenew?: boolean`) e `UpdateBudgetDetailsProps` (`autoRenew?: boolean`);
  - Definir `AutoRenewBudgetsResult` (`{ createdCount: number; markedSourceCount: number }`) e `BatchAutoRenewBudgetsResult` (`{ targetCompetence: string; processedUsers: number; createdCount: number; markedSourceCount: number; failedUsers: number }`).
- `domain/interfaces/budget-repository.interface.ts`:
  - Adicionar em `IBudgetRepository`:
    - `autoRenewEligibleBudgetsForUser(userId: string, targetYear: number, targetMonth: number, now?: Date): Promise<AutoRenewBudgetsResult>`
    - `findActiveUserIdsWithPendingAutoRenewal(targetYear: number, targetMonth: number, limit: number, afterUserId?: string): Promise<string[]>`

### 2.2. Aplicação (`application/`)
- `application/dto/budget.dto.ts`:
  - `CreateBudgetDto`: `autoRenew?: boolean | undefined`
  - `UpdateBudgetDto`: `autoRenew?: boolean | undefined`
  - `BudgetResponseDto`: `autoRenew: boolean`
- `application/mappers/budget.mapper.ts`:
  - Mapear `autoRenew` e `autoRenewedToCompetence` em `toEntity` e `autoRenew` em `toDto`.
- `application/services/auto-renew-budgets.service.ts` (novo):
  - `renewForUserIfCurrentCompetence(userId: string, year: number, month: number, now?: Date): Promise<AutoRenewBudgetsResult>`:
    - Verifica `getCurrentSaoPauloCompetence(now)`; se diferente de `(year, month)`, retorna `{ createdCount: 0, markedSourceCount: 0 }` sem consultar banco;
    - Executa `budgetRepository.autoRenewEligibleBudgetsForUser(userId, year, month, now)` e registra log `info` apenas quando `createdCount > 0`.
  - `renewAllActiveUsers(now?: Date): Promise<BatchAutoRenewBudgetsResult>`:
    - Calcula `(targetYear, targetMonth)` via `getCurrentSaoPauloCompetence(now)`;
    - Itera usuários `ACTIVE` com candidatos pendentes em lotes de 100 (`findActiveUserIdsWithPendingAutoRenewal`), executando `autoRenewEligibleBudgetsForUser` com isolamento de erro por usuário.
- `application/services/budgets.service.ts`:
  - Injetar opcionalmente `autoRenewBudgetsService?: Pick<AutoRenewBudgetsService, "renewForUserIfCurrentCompetence">` (mantendo compatibilidade com testes existentes que instanciam `BudgetsService` com 3 argumentos);
  - `createBudget`: passa `autoRenew: input.autoRenew ?? false`;
  - `updateBudget`: permite atualizar apenas `autoRenew` (rejeitando `400` somente quando `limitAmount`, `notes` e `autoRenew` forem todos `undefined`);
  - `copyPreviousMonthBudgets`: copia `autoRenew: item.budget.autoRenew`;
  - `listBudgets`: antes de chamar `budgetRepository.findManyByUserId(query)`, executa `await this.autoRenewBudgetsService?.renewForUserIfCurrentCompetence(input.userId, year, month)` dentro de `try/catch` (falha registrada em `logger.error` sem bloquear a listagem ou o Dashboard).

### 2.3. Infraestrutura (`infrastructure/`)
- `infrastructure/repositories/prisma-budget.repository.ts`:
  - Atualizar `create`, `createMany` e `update` para persistir `autoRenew` e `autoRenewedToCompetence`;
  - Implementar `autoRenewEligibleBudgetsForUser(userId, targetYear, targetMonth, now)`:
    1. Consulta rápida filtrada pelo índice: busca orçamentos de `userId` com `autoRenew: true`, `autoRenewedToCompetence: null`, competência `< (targetYear, targetMonth)` e `category: { status: CategoryStatus.ACTIVE }`. Se vazio, retorna `{ createdCount: 0, markedSourceCount: 0 }`;
    2. Para os `categoryId`s candidatos, busca o orçamento mais recente de cada categoria estritamente anterior a `(targetYear, targetMonth)` (ordenado por `year DESC, month DESC`);
    3. Filtra apenas os candidatos que coincidem com o orçamento mais recente da respectiva categoria (garantindo que desativar `autoRenew` em um mês mais recente encerra a cadeia);
    4. Ordena os elegíveis por `id` ascendente (evitando deadlocks em concorrência);
    5. Executa em `prisma.$transaction`:
       - Reivindica atomicamente cada origem via `tx.budget.updateMany({ where: { id: source.id, userId, autoRenewedToCompetence: null }, data: { autoRenewedToCompetence: targetCompetence } })`;
       - Coleta apenas os `source` onde `count === 1`;
       - Se houver reivindicados, cria os novos orçamentos via `tx.budget.createMany({ data: ..., skipDuplicates: true })` (com `autoRenew: true`, `autoRenewedToCompetence: null`, `limitAmount` e `notes` da origem).
       - Nota: em ambientes/testes sem `$transaction` no mock do Prisma client, suporta fallback seguro ou tipagem explícita de `$transaction` opcional em `PrismaBudgetClient`.
  - Implementar `findActiveUserIdsWithPendingAutoRenewal(targetYear, targetMonth, limit, afterUserId)`:
    - Busca `userId`s distintos ordenados por `userId ASC` onde `autoRenew: true`, `autoRenewedToCompetence: null`, competência `< (targetYear, targetMonth)`, `category: { status: ACTIVE }` e `user: { status: ACTIVE }`.
- `infrastructure/schedulers/budget-auto-renewal.scheduler.ts` (novo):
  - Segue o padrão de `RecurringTransactionsScheduler` (`CHECK_INTERVAL_MS = 15 * 60 * 1000`, `SCHEDULE_HOUR = 0` em `America/Sao_Paulo`, `lastRunDateKey`, `JobExecutionLock`, `timer.unref?.()`).

### 2.4. Apresentação, Wiring e OpenAPI
- `presentation/schemas/budgets.schemas.ts`:
  - `createBudgetSchema`: adicionar `autoRenew: z.boolean({ error: "A opção de repetição mensal deve ser booleana." }).optional()`;
  - `updateBudgetSchema`: adicionar `autoRenew: z.boolean({ error: "A opção de repetição mensal deve ser booleana." }).optional()` e incluir `data.autoRenew !== undefined` no `.refine`.
- `presentation/controllers/budgets.controller.ts`: repassar `autoRenew` em `create` e `update`.
- `modules/budgets/index.ts`: exportar `AutoRenewBudgetsService` e `BudgetAutoRenewalScheduler`.
- `src/app/compositon-root.ts` e `src/server.ts`: instanciar `AutoRenewBudgetsService`, injetar em `BudgetsService`, instanciar `BudgetAutoRenewalScheduler` com `JobExecutionLock` e chamar `start()`/`stop()` no ciclo de vida do servidor.
- `src/shared/presentation/docs/openapi-document.ts` e `src/shared/presentation/docs/paths/budgets.paths.ts`: adicionar `autoRenew: { type: "boolean" }` em `Budget` e atualizar o sumário de `PATCH /api/v1/budgets/{budgetId}`.

---

## 3. Estratégia de Testes (`backend/test/`)

- Atualizar e expandir testes de `budgets` (`budget.entity.test.ts`, `budgets.service.test.ts`, `budgets.routes.test.ts`):
  - Criação/edição com `autoRenew: true`/`false` (incluindo PATCH alterando apenas `autoRenew`);
  - Cópia manual preservando `autoRenew`;
  - Renovação sob demanda no mês atual (sucesso, preservação de orçamento já existente no mês alvo, não recriação após exclusão manual porque `autoRenewedToCompetence` já está preenchido, não renovação para meses futuros/passados, não renovação para categoria inativa, interrupção da cadeia ao desmarcar `autoRenew` no mês mais recente, captura após salto de mês sem acesso, idempotência sob concorrência);
  - Agendador `BudgetAutoRenewalScheduler` (execução única por dia às `00h America/Sao_Paulo`, bloqueio por `JobExecutionLock`, isolamento de falhas por usuário no batch);
- Rodar `swagger.routes.test.ts`, `dashboard.service.test.ts` e `database-maintenance.test.ts`.
