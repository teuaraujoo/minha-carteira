# SDD — Processamento Automático de Transações Recorrentes (`recurring-transactions-processing`)

## 1. Alterações de Banco de Dados (Prisma + PostgreSQL)

### 1.1. Enums (`backend/prisma/schema.prisma`)

```prisma
enum RecurringTransactionStatus {
  ACTIVE
  INACTIVE
  CLOSED
}

enum NotificationType {
  // ... existentes ...
  RECURRING_TRANSACTION_GENERATED
}
```

### 1.2. Tabela `transactions`

```prisma
model Transaction {
  // ... campos existentes ...
  recurringTransactionId   String?               @map("recurring_transaction_id") @db.Uuid
  recurrenceOccurrenceDate DateTime?             @map("recurrence_occurrence_date") @db.Date
  recurringTransaction     RecurringTransaction? @relation(fields: [recurringTransactionId], references: [id], onDelete: SetNull)

  @@unique([recurringTransactionId, recurrenceOccurrenceDate], map: "uq_transactions_recurring_occurrence")
  @@index([userId, recurringTransactionId, deletedAt])
  @@map("transactions")
}
```

Na tabela `RecurringTransaction`, adicionar relação inversa `transactions Transaction[]`.

### 1.3. Regras da Migration SQL

- Executar `ALTER TYPE "RecurringTransactionStatus" ADD VALUE IF NOT EXISTS 'CLOSED';` e `ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'RECURRING_TRANSACTION_GENERATED';` **fora de bloco `BEGIN; ... COMMIT;`** (requisito do PostgreSQL para `ALTER TYPE ... ADD VALUE`).
- Dentro de transação (ou instruções idempotentes `IF NOT EXISTS`):
  - Adicionar `recurring_transaction_id UUID NULL` e `recurrence_occurrence_date DATE NULL` em `transactions`;
  - Criar FK `transactions_recurring_transaction_id_fkey` (`ON DELETE SET NULL ON UPDATE CASCADE`);
  - Criar índice único `uq_transactions_recurring_occurrence` em `(recurring_transaction_id, recurrence_occurrence_date)`;
  - Criar índice `transactions_user_id_recurring_transaction_id_deleted_at_idx` em `(user_id, recurring_transaction_id, deleted_at)`.
- Criar `down.sql` correspondente documentando reversão segura.

---

## 2. Domínio e Calculadora de Datas (`backend/src/modules/recurring-transactions/domain/`)

### 2.1. `RecurringTransactionStatus.CLOSED`
- Atualizar `recurring-transaction.enums.ts`:
  - `RecurringTransactionStatus`: adicionar `CLOSED = "CLOSED"`.
  - `RecurringTransactionStatusFilter`: adicionar `CLOSED = "CLOSED"`.
- Atualizar `RecurringTransaction` (`recurring-transaction.entity.ts`):
  - `updateDetails`, `deactivate` e `reactivate` rejeitam regras com `status === CLOSED` (mapeado para `409 Conflict` no serviço);
  - `softDelete` continua permitido em regras `CLOSED`;
  - Novo método de domínio `advanceAfterOccurrence(nextRunDate: string | null, updatedAt?: Date)` (ou `close(updatedAt?: Date)`):
    - Quando `nextRunDate !== null` (ainda `<= endDate` ou sem `endDate`): atualiza `nextRunDate` mantendo `status = ACTIVE`.
    - Quando `nextRunDate === null` (próxima ocorrência ultrapassaria `endDate`): altera `status = CLOSED`, mantém `nextRunDate` na última data válida processada (preservando invariante `nextRunDate <= endDate`) e `inactivatedAt = null`.

### 2.2. Calculadora pura de próxima ocorrência (`domain/services/recurrence-schedule.calculator.ts`)
- Assinatura principal:
  ```ts
  export function getSaoPauloCivilDateKey(now: Date): string; // YYYY-MM-DD em America/Sao_Paulo
  export function computeNextOccurrenceDate(params: {
    startDate: string; // âncora civil YYYY-MM-DD
    currentDate: string; // ocorrência recém-processada YYYY-MM-DD
    frequency: RecurringFrequency;
    interval: number;
  }): string;
  ```
- Regras de cálculo em aritmética civil UTC pura (sem desvio de DST/fuso):
  - **`DAILY`**: soma `interval` dias a `currentDate`.
  - **`WEEKLY`**: soma `interval * 7` dias a `currentDate`.
  - **`MONTHLY`**: soma `interval` meses a `(currentDate.year, currentDate.month)` e usa `Math.min(anchorDay, lastDayOfTargetMonth)` onde `anchorDay` é o dia de `startDate`.
    - Exemplo: `startDate = 2026-01-31`, `interval = 1`:
      - após `2026-01-31` → `2026-02-28`
      - após `2026-02-28` → `2026-03-31`
      - após `2026-03-31` → `2026-04-30`
  - **`YEARLY`**: soma `interval` anos a `currentDate.year`, mantendo `anchorMonth` de `startDate` e `Math.min(anchorDay, lastDayOfTargetMonth)`.
    - Exemplo: `startDate = 2024-02-29`, `interval = 1`: `2025-02-28`, `2026-02-28`, `2027-02-28`, `2028-02-29`.

---

## 3. Motor de Processamento, Concorrência e Idempotência

### 3.1. Constantes operacionais
- `RECURRING_BATCH_SIZE = 100`
- `RECURRING_BATCH_CONCURRENCY = 5`
- `MAX_OCCURRENCES_PER_RULE_PER_RUN = 31`
- `SCHEDULE_TIMEZONE = "America/Sao_Paulo"`
- `SCHEDULE_HOUR = 3` (03h00)
- `CHECK_INTERVAL_MS = 15 * 60 * 1000` (verifica a cada 15 min)

### 3.2. Fronteira de Despacho (pronta para futura fila externa)
- Definir contrato interno `IRecurringRuleExecutionDispatcher` (ou `processRuleById(recurringId, asOfDate)`):
  - Nesta entrega, `InProcessBoundedDispatcher` executa lotes com concorrência máxima de `5` promises simultâneas sem dependências externas.
  - No futuro, pode ser substituído por um adapter de BullMQ/SQS/Cloudflare Queues sem alterar `ProcessDueRecurringTransactionsService` nem o repositório transacional.

### 3.3. Paginação por Cursor (Keyset) no Repositório (`PrismaRecurringProcessingRepository`)
- Consulta de lote (`findDueBatch`):
  ```sql
  -- Equivalente Prisma utilizando o índice parcial idx_recurring_transactions_due_active:
  WHERE status = 'ACTIVE'
    AND deleted_at IS NULL
    AND next_run_date <= $asOfDate
    AND (
      -- quando cursor presente:
      next_run_date > $cursorDate
      OR (next_run_date = $cursorDate AND id > $cursorId)
    )
  ORDER BY next_run_date ASC, id ASC
  LIMIT 100
  ```
- O loop `while (true)` executa até `batch.length === 0`, avançando o cursor para `(last.nextRunDate, last.id)` ao final de cada lote e encerrando antecipadamente quando `batch.length < 100`.

### 3.4. Execução Atômica por Recorrência (`processSingleRule`)
Dentro de `prisma.$transaction(async (tx) => ...)`:
1. Adquire lock exclusivo na linha da recorrência via `SELECT id FROM recurring_transactions WHERE id = $1::uuid AND status = 'ACTIVE' AND deleted_at IS NULL FOR UPDATE SKIP LOCKED`:
   - Se retornar vazio (já está bloqueada por execução concorrente, ou já foi desativada/fechada/excluída), retorna resultado `{ outcome: "skipped_locked_or_inactive" }` sem erro.
2. Recarrega a recorrência com `user.status`, `account.status` e `category.status`.
3. Aplica regras de entidades inativas:
   - `user.status !== "ACTIVE"` → retorna `{ outcome: "skipped_inactive_user" }` (sem alterar `nextRunDate`).
   - `accountId === null` ou `!account` ou `account.status !== "ACTIVE"` → retorna `{ outcome: "skipped_inactive_account" }` (sem alterar `nextRunDate`).
   - `categoryId !== null` e (`!category` ou `category.status !== "ACTIVE"`) → define `effectiveCategoryId = null`.
4. Loop de ocorrências enquanto `occurrenceDate <= asOfDate` e `count < MAX_OCCURRENCES_PER_RULE_PER_RUN`:
   - Tenta criar a `Transaction` (`status = PENDING`, `confirmedAt = null`, `description = recurring.name`, `notes = recurring.description`, `amount = recurring.amount`, `type = recurring.type`, `accountId = recurring.accountId`, `categoryId = effectiveCategoryId`, `transactionDate = occurrenceDate`, `recurringTransactionId = recurring.id`, `recurrenceOccurrenceDate = occurrenceDate`).
   - **Idempotência `P2002`:** antes de inserir (ou via `SAVEPOINT`/verificação `findFirst` por `(recurringTransactionId, recurrenceOccurrenceDate)` dentro da transação com lock), se já existir transação para aquele par (inclusive com `deletedAt != null`), **não** insere duplicado e contabiliza `alreadyExisted`, seguindo para avançar `nextRunDate`.
     - *Nota PostgreSQL:* como `P2002` aborta a transação aberta se não houver savepoint, fazemos a verificação `findUnique({ where: { recurringTransactionId_recurrenceOccurrenceDate: ... } })` sob o lock `FOR UPDATE` da recorrência (evitando aborto da transação) **mantendo** a constraint `UNIQUE` no banco como blindagem física contra qualquer corrida externa.
   - Calcula `candidateNext = computeNextOccurrenceDate(...)`.
   - Se `recurring.endDate !== null && candidateNext > recurring.endDate`:
     - Marca `closed = true`, mantém `finalNextRunDate = occurrenceDate` e encerra o loop.
   - Caso contrário, atualiza `occurrenceDate = candidateNext`.
5. Persiste o novo estado em `recurring_transactions` (`nextRunDate` e, se encerrada, `status = CLOSED`).
6. Fora da transação (após commit), para cada transação efetivamente criada nesta execução, dispara `notificationsService?.notifyRecurringTransactionGenerated(...)` em bloco `try/catch` *best-effort*.

### 3.5. Geração Imediata na Criação (`RecurringTransactionsService.createRecurringTransaction`)
- Após criar e persistir a recorrência:
  - Calcula `today = getSaoPauloCivilDateKey(new Date())`.
  - Se `created.nextRunDate <= today` e o processador estiver injetado:
    - Invoca `processSingleRule(created.id, today)` em `try/catch` (se falhar por erro transitório, loga erro sem desfazer o cadastro da recorrência, e o cron diário assume).
    - Recarrega a recorrência atualizada para devolver ao cliente o `nextRunDate` / `status` real pós-processamento imediato.

### 3.6. Processamento Manual por Card (`POST /api/v1/recurring-transactions/:recurringId/process-now`)
- **Rota:** `router.post("/:recurringId/process-now", authenticate, validateCsrf, controller.processNow)`.
- **Validação de entrada:** `recurringIdParamSchema` (UUID válido, `.strict()`). Sem body obrigatório.
- **Execução atômica (`PrismaRecurringProcessingRepository.processRuleNow`):**
  1. Abre `prisma.$transaction` e adquire lock exclusivo na linha (`SELECT id FROM recurring_transactions WHERE id = $1::uuid AND user_id = $2::uuid AND deleted_at IS NULL FOR UPDATE`). Se não existir → `404 Not Found`.
  2. Verifica `status === ACTIVE`; se `INACTIVE` ou `CLOSED` → `409 Conflict`.
  3. Verifica conta vinculada (`accountId !== null` e `account.status === ACTIVE`); se nula ou inativa → `409 Conflict`.
  4. Resolve `effectiveCategoryId = category && category.status === ACTIVE ? recurring.categoryId : null`.
  5. Define `occurrenceDate = recurring.nextRunDate` e `effectiveTransactionDate = getSaoPauloCivilDateKey(now)`.
  6. Verifica se já existe registro em `transactions` com `(recurringTransactionId, recurrenceOccurrenceDate = occurrenceDate)`. Se existir → `409 Conflict` (*"Esta ocorrência já foi processada anteriormente."*).
  7. Cria a `Transaction` com:
     - `status = CONFIRMED`, `confirmedAt = now`;
     - `transactionDate = effectiveTransactionDate` (`hoje` em `America/Sao_Paulo`);
     - `recurringTransactionId = recurring.id`, `recurrenceOccurrenceDate = occurrenceDate`;
     - `description = recurring.name`, `notes = recurring.description`, `amount = recurring.amount`, `type = recurring.type`, `accountId = recurring.accountId`, `categoryId = effectiveCategoryId`.
  8. Atualiza atomicamente `accounts.current_balance` (`increment: amount` se `INCOME`, `decrement: amount` se `EXPENSE`) na mesma transação.
  9. Calcula `candidateNext = computeNextOccurrenceDate({ startDate, currentDate: occurrenceDate, frequency, interval })`:
     - Se `endDate !== null && candidateNext > endDate`: atualiza `recurring_transactions` para `status = CLOSED` mantendo `nextRunDate = occurrenceDate`;
     - Caso contrário: atualiza `nextRunDate = candidateNext`.
  10. Commit e retorno de `{ recurringTransaction, transaction }` com HTTP `201 Created`.
- **Pós-commit (best-effort):** Se `transaction.type === EXPENSE && transaction.categoryId !== null`, chama `notificationsService?.checkBudgetThresholdsForExpense(...)`.

### 3.7. Agendador e Script CLI
- **Scheduler (`infrastructure/schedulers/recurring-transactions.scheduler.ts`):**
  - `RecurringTransactionsScheduler` no mesmo padrão de `InactiveAccountsPurgeScheduler`:
    - `getSaoPauloClockParts(now)` para `America/Sao_Paulo`;
    - Executa quando `hour === 3 && lastRunDateKey !== dateKey`;
    - Trava `isRunning` contra reentrância;
    - `timer.unref?.()` para não prender encerramento do processo;
    - Registrado em `compositon-root.ts` e iniciado/parado em `server.ts`.
- **Script CLI (`backend/prisma/scripts/recurring-transactions/process-due.ts`):**
  - Script npm/yarn `"recurring:process": "tsx prisma/scripts/recurring-transactions/process-due.ts"` em `backend/package.json`;
  - Imprime resumo JSON (`asOfDate`, `batchesProcessed`, `rulesEvaluated`, `transactionsCreated`, `occurrencesAlreadyExisted`, `rulesClosed`, `skippedInactiveUser`, `skippedInactiveAccount`, `failedRulesCount`, `notificationsFailedCount`) e retorna `process.exitCode = 1` se `failedRulesCount > 0`.

---

## 4. Contratos HTTP, Notificações e OpenAPI

### 4.1. Notificação In-App (`NotificationsService`)
- Novo método `notifyRecurringTransactionGenerated(input)`:
  - `category`: `NotificationCategory.FINANCE`
  - `type`: `NotificationType.RECURRING_TRANSACTION_GENERATED`
  - `title`: `"Lançamento recorrente gerado"`
  - `message`: ex. `"\"Aluguel\" (R$ 1.800,00) foi lançado como pendente para 10/03/2026."`
  - `actionUrl`: `"/transactions"`
  - `dedupeKey`: `recurring-generated:${recurringTransactionId}:${occurrenceDate}`
  - Respeita preferência `financeEnabled`.

### 4.2. DTOs e Schemas HTTP
- **`TransactionResponseDto`** (e `DashboardRecentTransactionDto` / `DashboardPendingTransactionDto`):
  - Adicionar `recurringTransactionId: string | null` e `recurrenceOccurrenceDate: string | null`.
- **`ListRecurringTransactionsQueryDto` / `recurring-transactions.schemas.ts`:**
  - `status` passa a aceitar `"ACTIVE" | "INACTIVE" | "CLOSED" | "ALL"`.
  - `meta` da listagem adiciona `closedCount: number`.
- **OpenAPI 3.1:**
  - Atualizar `recurring-transactions.paths.ts` (incluindo `POST /api/v1/recurring-transactions/{recurringId}/process-now` e status `CLOSED`), `transactions.paths.ts`, `dashboard.paths.ts` e `notifications.paths.ts` refletindo `recurringTransactionId`, `recurrenceOccurrenceDate` e `RECURRING_TRANSACTION_GENERATED` (total OpenAPI atualizado para **91 operações**).

---

## 5. Plano de Testes (Backend)

1. **`test/recurring-transactions/recurrence-schedule.calculator.test.ts`:**
   - `DAILY`, `WEEKLY`, `MONTHLY` (âncora dia 29/30/31 passando por fevereiro comum e bissexto e voltando em março) e `YEARLY` (29/02 bissexto).
2. **`test/recurring-transactions/process-due-recurring-transactions.service.test.ts`:**
   - Lote multi-página (>100 regras, ex.: 250 regras em 3 lotes por cursor sem pular nem loop infinito);
   - Catch-up limitado a 31 ocorrências por regra;
   - Transição automática para `CLOSED` ao atingir `endDate`;
   - Idempotência (reprocessamento e ocorrência soft-deleted não duplicam);
   - Usuário `INACTIVE` pula, conta `INACTIVE`/nula pula, categoria `INACTIVE` cria com `categoryId = null`;
   - Falha isolada em 1 regra não aborta o lote;
   - Emissão best-effort de notificação in-app `RECURRING_TRANSACTION_GENERATED`;
   - `processRuleNow`: cria transação `CONFIRMED` na data de hoje, movimenta saldo da conta, grava `recurrenceOccurrenceDate = nextRunDate`, avança `nextRunDate` ou encerra em `CLOSED`, rejeita `INACTIVE`/`CLOSED`/conta inativa/duplicidade com `409` e aciona alerta de orçamento em despesas.
3. **`test/recurring-transactions/recurring-transactions.scheduler.test.ts`:**
   - Disparo apenas às 03h `America/Sao_Paulo`, bloqueio de duplicidade no mesmo dia e bloqueio de reentrância.
4. **Atualização dos testes existentes:**
   - `recurring-transactions` CRUD (criação com `startDate <= hoje` disparando geração imediata; rota HTTP `POST /:recurringId/process-now` com auth + CSRF; bloqueio `409` em edição/desativação/reativação de `CLOSED`; `closedCount` em `meta`);
   - `swagger.routes.test.ts` validando integridade dos schemas OpenAPI e nova contagem de rotas.
