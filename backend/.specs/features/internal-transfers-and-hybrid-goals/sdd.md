# SDD — Transferências Internas, Recorrências Internas e Aportes Híbridos em Metas (`internal-transfers-and-hybrid-goals`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### 1.1. Enums (`backend/prisma/schema.prisma`)

```prisma
enum TransactionType {
  INCOME
  EXPENSE
  TRANSFER
}

enum GoalContributionMode {
  EXPENSE
  TRANSFER
  RECORD_ONLY
}
```

### 1.2. Alterações em Modelos Existentes
- **`Account` (`accounts`):**
  - Nomear relações existentes e adicionar inversas de destino:
    - `transactions Transaction[] @relation("TransactionOriginAccount")`
    - `destinationTransactions Transaction[] @relation("TransactionDestinationAccount")`
    - `recurringTransactions RecurringTransaction[] @relation("RecurringOriginAccount")`
    - `destinationRecurringTransactions RecurringTransaction[] @relation("RecurringDestinationAccount")`
    - `goalContributions GoalContribution[] @relation("GoalContributionOriginAccount")`
    - `destinationGoalContributions GoalContribution[] @relation("GoalContributionDestinationAccount")`
- **`Transaction` (`transactions`):**
  - `destinationAccountId String? @map("destination_account_id") @db.Uuid`
  - `account Account @relation("TransactionOriginAccount", fields: [accountId], references: [id])`
  - `destinationAccount Account? @relation("TransactionDestinationAccount", fields: [destinationAccountId], references: [id])`
  - Novo índice: `@@index([userId, destinationAccountId, deletedAt])`
- **`RecurringTransaction` (`recurring_transactions`):**
  - `destinationAccountId String? @map("destination_account_id") @db.Uuid`
  - `account Account? @relation("RecurringOriginAccount", fields: [accountId], references: [id])`
  - `destinationAccount Account? @relation("RecurringDestinationAccount", fields: [destinationAccountId], references: [id])`
  - Novo índice: `@@index([userId, destinationAccountId, deletedAt])`
- **`GoalContribution` (`goal_contributions`):**
  - `mode GoalContributionMode @default(EXPENSE)`
  - `accountId String? @map("account_id") @db.Uuid` (alterado para opcional)
  - `destinationAccountId String? @map("destination_account_id") @db.Uuid`
  - `account Account? @relation("GoalContributionOriginAccount", fields: [accountId], references: [id])`
  - `destinationAccount Account? @relation("GoalContributionDestinationAccount", fields: [destinationAccountId], references: [id])`
- **`GroupContribution` (`group_contributions`):**
  - `accountId String? @map("account_id") @db.Uuid` (alterado para opcional para permitir migração `from-goal` de aportes `RECORD_ONLY` sem conta)
  - `account Account? @relation(fields: [accountId], references: [id])`

### 1.3. Migration SQL (`20261231120000_add_internal_transfers_and_hybrid_goals`)
- **Atenção PostgreSQL `55P04`:** executar `ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER';` **fora** de qualquer DML/CHECK que referencie o literal `'TRANSFER'` na mesma transação (ou antes do `BEGIN;`), e dentro de `BEGIN; ... COMMIT;` aplicar:
  1. Criação idempotente do enum `GoalContributionMode` (`DO $$ BEGIN CREATE TYPE "GoalContributionMode" AS ENUM ('EXPENSE', 'TRANSFER', 'RECORD_ONLY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`);
  2. `ALTER TABLE "transactions" ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;` + FK `transactions_destination_account_id_fkey` + índice `transactions_user_id_destination_account_id_deleted_at_idx` + `CHECK ("destination_account_id" IS NULL OR "destination_account_id" <> "account_id")`;
  3. `ALTER TABLE "recurring_transactions" ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;` + FK `recurring_transactions_destination_account_id_fkey` + índice `recurring_transactions_user_id_destination_account_id_deleted_at_idx` + `CHECK ("destination_account_id" IS NULL OR "destination_account_id" <> "account_id")`;
  4. `ALTER TABLE "goal_contributions" ADD COLUMN IF NOT EXISTS "mode" "GoalContributionMode" NOT NULL DEFAULT 'EXPENSE';`, `ALTER COLUMN "account_id" DROP NOT NULL;`, `ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;` + FK `goal_contributions_destination_account_id_fkey` + `CHECK ("destination_account_id" IS NULL OR "account_id" IS NULL OR "destination_account_id" <> "account_id")`;
  5. `ALTER TABLE "group_contributions" ALTER COLUMN "account_id" DROP NOT NULL;`;
  6. Registro idempotente em `_prisma_migrations` (`INSERT INTO "_prisma_migrations" ... WHERE NOT EXISTS (...)`).
- **`down.sql`:** dentro de `BEGIN; ... COMMIT;`, remove constraints, FKs, índices, colunas adicionadas, restaura `NOT NULL` em `account_id` apenas quando seguro (ou documenta pré-condição de ausência de nulos/transferências), remove o tipo `GoalContributionMode` e deleta o registro de `_prisma_migrations`.

---

## 2. Alterações por Módulo Backend

### 2.1. Auxiliar compartilhado de saldo em 2 contas (anti-deadlock)
- Sempre que uma operação mutar saldo de **duas contas** (`accountId` e `destinationAccountId`), executar os dois `tx.account.update` (ou `updateMany` com guarda de status/saldo) em **ordem determinística por UUID (`a.id.localeCompare(b.id)`)**:
  - Na aplicação (`create CONFIRMED` / `confirm` / `processRuleNow` / `goal TRANSFER`): origem sofre `{ decrement: amount }`, destino sofre `{ increment: amount }`.
  - No estorno (`softDelete` de `CONFIRMED` `TRANSFER`): origem sofre `{ increment: amount }`, destino sofre `{ decrement: amount }`.

### 2.2. Módulo `transactions`
- **Enum (`transaction.enums.ts`):** `TransactionType.TRANSFER = "TRANSFER"`.
- **Entidade (`transaction.entity.ts`):**
  - Adicionar `destinationAccountId: string | null`;
  - Validar invariantes no construtor:
    - `type === TRANSFER` → `destinationAccountId !== null` e `destinationAccountId !== accountId`;
    - `type !== TRANSFER` → `destinationAccountId === null`;
  - Atualizar `getSignedBalanceDelta()` (retorna `+amount` para `INCOME`, `-amount` para `EXPENSE` e `-amount` na origem para `TRANSFER`, ou método auxiliar explícito para origem/destino).
- **Schemas (`transactions.schemas.ts`):**
  - `createTransactionSchema`: adicionar `destinationAccountId` opcional/nullable UUID; `type` aceita `INCOME | EXPENSE | TRANSFER`; `.superRefine` valida obrigatoriedade e distinção para `TRANSFER`, e proibição para `INCOME`/`EXPENSE`.
  - `listTransactionsQuerySchema`: `type` aceita `INCOME | EXPENSE | TRANSFER`.
- **Service (`transactions.service.ts`):**
  - Em `createTransaction`: validar conta de destino (pertence ao usuário + `ACTIVE`); se `type === TRANSFER` e `input.categoryId === undefined`, resolver a categoria padrão ativa `"Transferências"` (via `CategoriesService` / helper de busca por nome padrão) como fallback silencioso (`null` se não existir no banco).
  - Em `confirmTransaction` e `createTransaction`: manter `checkBudgetThresholdsForExpense` restrito exclusivamente a `TransactionType.EXPENSE`.
- **Repository (`prisma-transaction.repository.ts`):**
  - `create`, `confirm`, `softDelete`: aplicar/reverter débito+crédito atômicos quando `type === TRANSFER` (em `confirm`, verificar que `accountId` e `destinationAccountId` estão `ACTIVE`);
  - `findManyByUserId`: filtro `accountId` usa `{ OR: [{ accountId: query.accountId }, { destinationAccountId: query.accountId }] }`; os `aggregate` de `summary` permanecem filtrando apenas `INCOME` e `EXPENSE`;
  - `softDelete`: quando `transaction.type === TRANSFER` e existir `goalContribution` vinculado, reverte a contribuição e decrementa a meta exatamente como já faz para `EXPENSE`.
- **DTO (`transaction.dto.ts` + `transaction.mapper.ts`):** incluir `destinationAccountId: string | null`.

### 2.3. Módulo `recurring-transactions`
- **Enum (`recurring-transaction.enums.ts`):** incluir `TransactionType.TRANSFER = "TRANSFER"`.
- **Entidade (`recurring-transaction.entity.ts`):**
  - Adicionar `destinationAccountId: string | null`;
  - Invariantes: `status === ACTIVE && type === TRANSFER` exige `destinationAccountId !== null && destinationAccountId !== accountId`; `type !== TRANSFER` exige `destinationAccountId === null`;
  - Em `updateDetails`: se mudar `type` para `INCOME`/`EXPENSE`, força `destinationAccountId = null`; se mudar para `TRANSFER`, exige `destinationAccountId` distinto de `accountId`.
- **Schemas (`recurring-transactions.schemas.ts`):** `transactionTypeSchema` inclui `TRANSFER`; `createRecurringTransactionSchema` e `updateRecurringTransactionSchema` aceitam `destinationAccountId` com validações em `.superRefine`.
- **Service (`recurring-transactions.service.ts`):**
  - Validar `destinationAccountId` ativo/do usuário na criação, edição e reativação;
  - Auto-selecionar categoria padrão `"Transferências"` quando `type === TRANSFER` e `categoryId === undefined` na criação.
- **Repository (`prisma-recurring-transaction.repository.ts`):**
  - Persistir/atualizar `destinationAccountId`;
  - Filtro `accountId` usa `OR: [{ accountId }, { destinationAccountId }]`;
  - Verificar se existe `summary` agregado por tipo e garantir que `TRANSFER` não seja somado em receitas/despesas mensais.
- **Processing Repository (`prisma-recurring-processing.repository.ts`):**
  - `processSingleRule`: incluir `destinationAccount: { select: { id: true, status: true } }`; para `type === TRANSFER`, se `!rule.destinationAccountId || !rule.destinationAccount` retorna `SKIPPED_MISSING_ACCOUNT`, se `rule.destinationAccount.status !== "ACTIVE"` retorna `SKIPPED_INACTIVE_ACCOUNT`; gravar `destinationAccountId` na `Transaction` `PENDING`.
  - `processRuleNow`: incluir `destinationAccount` na regra e na `existingPendingTx`; para `TRANSFER`, validar conta de destino ativa (`409`), gravar `destinationAccountId` (ao criar nova) e aplicar débito na origem + crédito no destino atomicamente (em ordem determinística de UUIDs).
- **Notifications (`notifications.service.ts`):**
  - Em `notifyRecurringTransactionGenerated`, suportar `type === "TRANSFER"` com título/mensagem próprios (`"Transferência recorrente gerada"`).

### 2.4. Módulo `goals` e Compatibilidade com `groups`
- **Enum (`goal.enums.ts`):** `GoalContributionMode = { EXPENSE: "EXPENSE", TRANSFER: "TRANSFER", RECORD_ONLY: "RECORD_ONLY" }`.
- **Entidade (`goal-contribution.entity.ts`):**
  - `mode: GoalContributionMode`, `accountId: string | null`, `destinationAccountId: string | null`.
- **Schemas (`goal.schemas.ts`):**
  - `contributionIdParamSchema`: `{ goalId: uuid, contributionId: uuid }`;
  - `createGoalContributionSchema`:
    - `mode`: `z.enum(["EXPENSE", "TRANSFER", "RECORD_ONLY"]).optional().default("EXPENSE")`
    - `accountId`: UUID opcional/nullable
    - `destinationAccountId`: UUID opcional/nullable
    - `categoryId`: UUID opcional/nullable
    - `amount`, `description`, `contributedAt`
    - `.superRefine`:
      - `EXPENSE`: exige `accountId`; proíbe `destinationAccountId`;
      - `TRANSFER`: exige `accountId` e `destinationAccountId` distintos;
      - `RECORD_ONLY`: proíbe `destinationAccountId`; `accountId` é opcional.
- **Service (`goals.service.ts`) & Repository (`prisma-goal-contribution.repository.ts`):**
  - `contribute`: aceita `mode`, `accountId`, `destinationAccountId`, `categoryId` (para `TRANSFER`, resolve categoria padrão `"Transferências"` quando `categoryId === undefined`); despacha para método transacional unificado `recordContribution` cobrindo os 3 modos atomicamente;
  - `reverseContribution({ goalId, contributionId, userId })`: novo endpoint `POST /api/v1/goals/:goalId/contributions/:contributionId/reverse` (`authenticate` + `validateCsrf`):
    - Valida meta existente do usuário e `status !== CONVERTED` (`409`);
    - Valida contribuição existente naquela meta, `kind === CONTRIBUTION`, `transactionId === null` (`409` se tiver transação vinculada) e `reversal === null` (`409` se já estornada);
    - Em `$transaction`, grava `GoalContribution(kind: REVERSAL, mode: RECORD_ONLY, accountId: contrib.accountId, destinationAccountId: null, transactionId: null, reversedContributionId: contrib.id, amount, description)` e executa `UPDATE goals SET current_amount = GREATEST(0, current_amount - amount)` mantendo `status` e `completed_at`.
  - `listByGoal`: inclui `account: { select: { id: true, name: true } }`, `destinationAccount: { select: { id: true, name: true } }` e `reversal: { select: { id: true } }` para preencher `accountName`, `destinationAccountName` e `isReversed` no `GoalContributionDto`.
- **Compatibilidade `groups` (`prisma-group.repository.ts` + `group-contribution.entity.ts` + `groups.service.ts`):**
  - Tornar `GroupContribution.accountId` e `account` opcionais (`string | null` / `{ id, name } | null`) para que `POST /api/v1/groups/from-goal` e `GET /api/v1/groups/:groupId/contributions` funcionem normalmente quando uma meta convertida possuir contribuições `RECORD_ONLY` sem conta vinculada.

### 2.5. Módulo `accounts` e `dashboard`
- **`PrismaAccountRepository`:**
  - `countLinkedTransactions`: `where: { userId, deletedAt: null, OR: [{ accountId }, { destinationAccountId: accountId }] }`;
  - `deleteByIdAndUserId`: também desativar e limpar `destinationAccountId = null` em `recurring_transactions`;
  - `getDetailMetrics`: buscar `OR: [{ accountId }, { destinationAccountId: accountId }]`, porém computar `income`, `expense`, `monthlySeries`, `categorySpend` e `pending` apenas quando `row.type === "INCOME"` ou `row.type === "EXPENSE"` (explicitando `else if (row.type === "EXPENSE")` para nunca classificar `TRANSFER` como despesa!).
- **`PrismaDashboardRepository` & `DashboardService`:**
  - `aggregateConfirmedMonthlyTotals`: filtrar explicitamente `AND type IN ('INCOME', 'EXPENSE')`;
  - `findRecentTransactions` e `getPendingSummaryAndItems`: incluir `destinationAccountId` e `destinationAccount: { select: { name: true } }` no DTO (`destinationAccountName: string | null`).

### 2.6. OpenAPI 3.1 & Testes
- Atualizar `transactions.paths.ts`, `recurring-transactions.paths.ts`, `goals.paths.ts` (adicionar `POST /api/v1/goals/{goalId}/contributions/{contributionId}/reverse`), `dashboard.paths.ts` e `openapi-document.ts`.
- Atualizar `backend/test/docs/swagger.routes.test.ts` (de 119 para **120** operações).
- Adicionar/estender testes automatizados cobrindo:
  1. Transferências internas (criar confirmada/pendente, confirmar, excluir com estorno duplo, contas iguais `400`, destino inativo `409`, filtro `OR` por conta, exclusão de `TRANSFER` do summary/Dashboard/Orçamentos/AccountMetrics);
  2. Recorrências internas (CRUD, cron gerando `PENDING` com `destinationAccountId`, skip quando destino inativo, `processNow` aplicando ambos os saldos);
  3. Metas híbridas (`RECORD_ONLY` sem saldo/sem transação, `RECORD_ONLY` com conta investimento de referência sem debitar, `TRANSFER` debitando origem + creditando destino + somando meta + estorno ao excluir transação, estorno direto de `RECORD_ONLY` via `/reverse` + bloqueios `409`, conversão `from-goal` com contribuição `RECORD_ONLY` sem conta).
