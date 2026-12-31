# Feature Backend — Transferências Internas entre Contas, Recorrências Internas e Aportes Híbridos em Metas (`internal-transfers-and-hybrid-goals`)

> **Status da spec:** Aprovada para implementação bloco a bloco.
> **Branch:** `feat/internal-transfers-and-hybrid-goals`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-internal-transfers-goals`

## 1. Objetivo

Evoluir o domínio financeiro do **Minha Carteira** para suportar:
1. **Transferências internas entre contas do próprio usuário (`TransactionType.TRANSFER`)** em **1 único lançamento atômico**, debitando a conta de origem e creditando a conta de destino sem distorcer receitas, despesas, fluxo mensal, orçamentos ou métricas de gasto por categoria;
2. **Transferências internas recorrentes** em `recurring_transactions` (`type = TRANSFER` + `destinationAccountId`), executadas pelo cron diário (gerando transação `PENDING`) e pela ação manual `"Processar agora"` (confirmando/aplicando os dois saldos atomicamente);
3. **Aportes híbridos em metas individuais (`GoalContributionMode`)**, permitindo registrar aportes em 3 modos:
   - `RECORD_ONLY`: apenas registra o progresso na meta sem alterar saldo de contas e sem gerar transação (ideal para contas de investimento que funcionam como cofrinho/reserva), com suporte a **estorno direto** pelo histórico da meta;
   - `TRANSFER`: move o valor de uma conta de origem para uma conta de destino via `TransactionType.TRANSFER` (ex.: Conta Corrente → Conta de Investimentos), sem contar como despesa do mês e somando na meta em um único passo atômico;
   - `EXPENSE`: comportamento clássico atual (debita a conta de origem e gera `EXPENSE` confirmada), mantido como padrão retrocompatível.

---

## 2. Regras de Negócio

### 2.1. Transferência Interna em Transações (`POST /api/v1/transactions`)
- Novo valor `TRANSFER` no enum `TransactionType` (`INCOME | EXPENSE | TRANSFER`) e campo `destinationAccountId` (`UUID?`) em `transactions`.
- **Invariantes obrigatórias:**
  - Quando `type === TRANSFER`: `destinationAccountId` é obrigatório, deve ser um UUID válido pertencente ao usuário autenticado, deve estar com `status = ACTIVE` e **deve ser diferente de `accountId`** (`400 VALIDATION_ERROR` se igual).
  - Quando `type === INCOME` ou `EXPENSE`: `destinationAccountId` deve ser omitido ou `null` (`400 VALIDATION_ERROR` se informado).
- **Categoria padrão automática:** quando `type === TRANSFER` e `categoryId` for omitido (`undefined`), o serviço busca automaticamente a categoria padrão ativa **`Transferências`** (`isDefault = true`, `status = ACTIVE`); se o usuário enviar `categoryId: null` explicitamente (ou outra categoria ativa), o valor enviado é respeitado.
- **Impacto atômico nos saldos (com ordenação determinística de IDs para evitar deadlocks):**
  - **Criação `CONFIRMED`:** debita `accountId` e credita `destinationAccountId` na mesma `$transaction` (exigindo ambas ativas e do usuário).
  - **Criação `PENDING` e Confirmação (`PATCH /api/v1/transactions/:transactionId/confirm`):** enquanto `PENDING` não altera saldos; ao confirmar, valida que ambas as contas ainda estão ativas e aplica débito na origem + crédito no destino atomicamente.
  - **Exclusão lógica (`DELETE /api/v1/transactions/:transactionId`):** se `CONFIRMED`, reverte ambos atomicamente (credita a conta de origem de volta e debita a conta de destino). Se vinculada a uma contribuição de meta (`mode = TRANSFER`), também gera o registro `REVERSAL` e decrementa `goals.current_amount` com piso `0`, preservando exatamente as regras de estorno já vigentes.
- **Isolamento contábil (zero distorção):**
  - **Dashboard da Home (`GET /api/v1/dashboard`):** `monthlyIncome`, `monthlyExpense`, `monthlyResult` e `monthlyFlow` consideram exclusivamente `INCOME` e `EXPENSE` (`TRANSFER` nunca entra em receitas ou despesas). Já o impacto nos saldos das contas reflete automaticamente na separação **Saldo consolidado** vs. **Saldo em investimentos**.
  - **Últimas movimentações e pendentes da Home:** incluem `TRANSFER` retornando também `destinationAccountId` e `destinationAccountName` (`totalPendingIncome` e `totalPendingExpense` continuam somando apenas `INCOME` e `EXPENSE`).
  - **Orçamentos (`Budgets`) e notificações de limite de orçamento:** nunca consideram `TRANSFER`.
  - **Resumo da listagem de transações (`GET /api/v1/transactions`):** `totalIncome`, `totalExpense`, `netResult` e `pendingIncomeAmount` consideram apenas `INCOME` e `EXPENSE`.
  - **Filtro por conta (`accountId`):** retorna transações onde `accountId = X` **ou** `destinationAccountId = X`.
  - **Exclusão e métricas de contas (`Accounts`):**
    - `countLinkedTransactions` considera `OR: [{ accountId }, { destinationAccountId }]` (bloqueia `DELETE` com `409` se a conta for destino de transferência);
    - `getDetailMetrics` mantém `income`, `expense`, `netResult`, `monthlySeries` e `categorySpend` restritos a `INCOME` e `EXPENSE` (sem classificar `TRANSFER` no `else` como despesa).

### 2.2. Transferências Internas em Recorrências (`/api/v1/recurring-transactions`)
- `recurring_transactions` ganha `destinationAccountId` (`UUID?`) e passa a aceitar `type = TRANSFER`.
- **Validações (criação, edição e reativação):**
  - `type === TRANSFER` exige `accountId` e `destinationAccountId` ativos, pertencentes ao usuário e distintos entre si;
  - `type !== TRANSFER` exige `destinationAccountId === null` (ao editar de `TRANSFER` para `INCOME`/`EXPENSE`, limpa `destinationAccountId = null`);
  - Se `type === TRANSFER` e `categoryId` for omitido na criação, vincula automaticamente a categoria padrão ativa **`Transferências`** (quando existente).
- **Exclusão física de conta sem movimentações:** além de desvincular/desativar recorrências por `accountId`, também desativa e limpa `destinationAccountId = null` em recorrências onde a conta excluída era destino.
- **Filtro por conta (`GET /api/v1/recurring-transactions?accountId=...`):** inclui regras onde a conta é origem **ou** destino.
- **Processamento automático (cron + processamento imediato na criação):**
  - Para `type === TRANSFER`, verifica que tanto `accountId` quanto `destinationAccountId` existem e estão `ACTIVE` (caso contrário pula com `SKIPPED_MISSING_ACCOUNT` ou `SKIPPED_INACTIVE_ACCOUNT`);
  - Gera a transação `PENDING` copiando `destinationAccountId`;
  - Notificação in-app (`notifyRecurringTransactionGenerated`) trata `TRANSFER` com texto adequado em `pt-BR` (ex.: `"Transferência recorrente gerada"`).
- **Processamento manual (`POST /api/v1/recurring-transactions/:recurringId/process-now`):**
  - Valida origem e destino ativas (`409 Conflict` se inativa/ausente);
  - Ao confirmar uma ocorrência `PENDING` existente ou gerar uma nova `CONFIRMED`, aplica atomicamente débito na origem e crédito no destino (sem disparar verificação de orçamento).

### 2.3. Aportes Híbridos em Metas Individuais (`/api/v1/goals/:goalId/contributions`)
- Novo enum `GoalContributionMode`: `EXPENSE | TRANSFER | RECORD_ONLY` (padrão `EXPENSE` para total retrocompatibilidade).
- `goal_contributions` recebe `mode` (`default EXPENSE`), `accountId` opcional (`UUID?`) e `destinationAccountId` opcional (`UUID?`).
- `group_contributions.accountId` também se torna opcional (`UUID?`) apenas para preservar a conversão atômica `POST /api/v1/groups/from-goal` quando a meta contiver contribuições `RECORD_ONLY` sem conta vinculada (aportes diretos em grupos continuam exigindo `accountId`).
- **Comportamento por modo em `POST /api/v1/goals/:goalId/contributions`:**
  1. **`EXPENSE` (padrão se `mode` omitido):** exige `accountId` ativa com saldo `>= amount`, debita a conta, cria `Transaction(EXPENSE, CONFIRMED)`, cria `GoalContribution(mode: EXPENSE, transactionId)`, incrementa `goals.current_amount` e conclui automaticamente ao atingir `targetAmount`.
  2. **`TRANSFER`:** exige `accountId` e `destinationAccountId` ativas, distintas, pertencentes ao usuário e com saldo da origem `>= amount`; debita origem e credita destino atomicamente; cria `Transaction(TRANSFER, CONFIRMED, accountId, destinationAccountId, categoryId)` (com auto-seleção da categoria padrão `Transferências` quando `categoryId` não informado); cria `GoalContribution(mode: TRANSFER, accountId, destinationAccountId, transactionId)`; incrementa `goals.current_amount` e conclui automaticamente ao atingir `targetAmount`.
  3. **`RECORD_ONLY`:** `destinationAccountId` não é permitido (`400`); `accountId` é opcional (se informado, valida apenas que pertence ao usuário e está `ACTIVE`, **sem exigir saldo nem alterar `currentBalance`**); **não cria `Transaction`** (`transactionId = null`); cria `GoalContribution(mode: RECORD_ONLY, accountId: accountId ?? null, transactionId: null)`; incrementa `goals.current_amount` e conclui automaticamente ao atingir `targetAmount`.
- **Estorno direto de aporte `RECORD_ONLY` (`POST /api/v1/goals/:goalId/contributions/:contributionId/reverse`):**
  - Protegido por `authenticate` + `validateCsrf`;
  - Bloqueia com `409 Conflict` se a meta estiver `CONVERTED`, se o aporte possuir `transactionId !== null` (neste caso o estorno continua acontecendo ao excluir a transação correspondente) ou se o aporte já tiver sido estornado (`reversal !== null`);
  - Atomicamento cria `GoalContribution(kind: REVERSAL, mode: RECORD_ONLY, transactionId: null, reversedContributionId: contribution.id)` e decrementa `goals.current_amount = GREATEST(0, current_amount - amount)`, mantendo `status = COMPLETED` e `completedAt` intactos caso a meta já estivesse concluída.

---

## 3. Critérios de Aceite

- [ ] Migration SQL idempotente (com `ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER'` seguro fora de bloco que referencie o novo valor + `BEGIN; ... COMMIT;` + registro em `_prisma_migrations`) e `down.sql` passando `yarn prisma:validate` e `yarn prisma:generate`.
- [ ] `POST /api/v1/transactions`, `PATCH .../confirm`, `DELETE /api/v1/transactions/:id` e `GET /api/v1/transactions` suportam `TRANSFER` com movimentação atômica dos dois saldos, ordenação determinística anti-deadlock, filtro `OR` por conta e zero distorção em Dashboard, Orçamentos e Métricas de Conta.
- [ ] `recurring_transactions` suporta `type = TRANSFER` em CRUD, listagem, cron (`PENDING`) e `"Processar agora"` (`CONFIRMED` aplicando ambos os saldos).
- [ ] `POST /api/v1/goals/:goalId/contributions` suporta `RECORD_ONLY`, `TRANSFER` e `EXPENSE` (padrão retrocompatível), `POST /api/v1/goals/:goalId/contributions/:contributionId/reverse` estorna aportes `RECORD_ONLY` atomicamente, e `POST /api/v1/groups/from-goal` migra metas híbridas sem erro.
- [ ] OpenAPI 3.1 atualizado (incluindo o novo endpoint de estorno de aporte sem transação, elevando de 119 para **120** operações) com `swagger.routes.test.ts` e suítes unitárias/HTTP de `transactions`, `recurring-transactions`, `goals`, `accounts`, `dashboard`, `budgets` e `groups` passando sem falhas.
