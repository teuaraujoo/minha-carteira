# Feature — Processamento Automático de Transações Recorrentes (`recurring-transactions-processing`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/recurring-transactions-processing`

## 1. Objetivo

Implementar o motor de processamento automático de regras de transações recorrentes no backend — substituindo o estado atual de CRUD isolado — para gerar lançamentos `PENDING` automaticamente na carteira do usuário com garantia de idempotência, proteção contra concorrência, encerramento automático ao atingir `endDate`, notificação in-app e execução tanto agendada (cron diário às 03h) quanto sob demanda (script CLI e geração imediata na criação para o mesmo dia).

---

## 2. Decisões Fechadas e Alternativas Avaliadas

### 2.1. Frequência e horário do cron
- **Alternativas avaliadas:**
  1. Cron semanal (1x/semana) com janela de antecipação de 7 dias;
  2. Cron semanal olhando apenas `<= hoje` (causaria atraso de até 6 dias e acúmulo de recorrências diárias);
  3. **Cron diário às `03:00` (`America/Sao_Paulo`)** olhando `nextRunDate <= hoje`.
- **Escolha:** **Cron diário às `03:00` (`America/Sao_Paulo`)**. Elimina atraso de vencimento, trata recorrências diárias com naturalidade (1 lançamento por dia no dia exato) e aproveita o índice parcial já existente com custo quase nulo em dias sem vencimentos.

### 2.2. Arquitetura de execução: Lotes no PostgreSQL vs. Fila externa
- **Alternativas avaliadas:**
  1. **Opção 1 (Escolhida) — Agendador interno leve + script CLI manual + processamento em lotes de 100 por cursor (keyset) com concorrência controlada (5 por vez) e fronteira de despacho isolada por recorrência;**
  2. **Opção 2 — Fila baseada no PostgreSQL (`pg-boss` ou tabela de jobs com `SKIP LOCKED`):** dispensaria Redis, mas um worker fazendo polling contínuo impediria o **Neon PostgreSQL** de hibernar (*scale-to-zero*), consumindo compute 24/7;
  3. **Opção 3 — Fila externa dedicada (BullMQ + Redis/Upstash, AWS SQS ou Cloudflare Queues):** padrão de alta escala, porém exige provisionar e operar nova infraestrutura antes mesmo do primeiro deploy.
- **Escolha:** **Opção 1**, espelhando o padrão já adotado em `InactiveAccountsPurgeScheduler` + CLI manual, com interface desacoplada para o executor de 1 recorrência de modo que uma fila externa possa ser conectada no futuro sem reescrever regras de domínio.

### 2.3. Status inicial da transação gerada
- **Escolha:** Sempre **`PENDING`** (`confirmedAt = null`), sem debitar ou creditar automaticamente o saldo da conta até a confirmação explícita do usuário. O lançamento aparece imediatamente na lista de transações e no bloco de compromissos pendentes da Home.

### 2.4. Geração imediata na criação e catch-up de atrasadas
- **Escolha:**
  - Ao criar uma recorrência (`POST /api/v1/recurring-transactions`) cuja `startDate <= hoje` (`America/Sao_Paulo`), disparar o processamento dessa regra **imediatamente na criação** (retornando a recorrência já com `nextRunDate` atualizado ou `CLOSED` se era ocorrência única).
  - Em caso de ocorrências acumuladas/atrasadas (ex.: servidor offline ou `startDate` no passado), processar todas as datas vencidas até `hoje` respeitando um **teto de segurança de 31 ocorrências por regra por execução** (`MAX_OCCURRENCES_PER_RULE_PER_RUN = 31`).
  - O avanço de `nextRunDate` preserva sempre a **âncora do dia de `startDate`** (ex.: `startDate` no dia `31` mensal gera `28`/`29` em fevereiro e retorna para `31` em março; `29/02` anual ajusta para `28/02` em anos comuns e volta para `29/02` em bissextos).

### 2.5. Encerramento ao atingir `endDate` (`CLOSED`)
- **Alternativas avaliadas:** Marcar como `INACTIVE` (misturando pausa manual com fim de prazo) vs. novo status dedicado.
- **Escolha:** Adicionar **`CLOSED` ("Encerrada")** ao enum `RecurringTransactionStatus`. Quando a última ocorrência válida (`<= endDate`) for gerada e a próxima data calculada ultrapassar `endDate`, o processador muda o status da regra para `CLOSED` (mantendo `nextRunDate` na última data válida e `inactivatedAt = null`). Regras `CLOSED` ficam somente leitura para edição, desativação e reativação (`409 Conflict`), permitindo consulta e exclusão lógica (`DELETE`).

### 2.6. Vínculo e idempotência em `transactions`
- **Escolha:** Adicionar duas colunas opcionais na tabela `transactions`:
  - `recurringTransactionId` (`UUID`, nullable, FK para `recurring_transactions(id)` com `ON DELETE SET NULL`);
  - `recurrenceOccurrenceDate` (`DATE`, nullable, formato civil `YYYY-MM-DD`).
- Criar constraint única `UNIQUE (recurring_transaction_id, recurrence_occurrence_date)`.
- **Garantias:**
  - Bloqueio físico contra duplicação em execuções concorrentes ou reprocessamentos;
  - Se o usuário excluir logicamente (`soft delete`) uma ocorrência específica gerada por recorrência, o registro permanece com o par único no banco, impedindo o cron de recriá-la;
  - `ON DELETE SET NULL` preserva o histórico financeiro caso a regra recorrente seja removida fisicamente no futuro.
- **Mapeamento de campos:** `Transaction.description <- RecurringTransaction.name`, `Transaction.notes <- RecurringTransaction.description`, `Transaction.transactionDate <- occurrenceDate`, `Transaction.amount`, `type`, `accountId`, `userId` da regra.

### 2.7. Comportamento diante de entidades inativas
- **Usuário `INACTIVE`:** Pular a regra sem gerar transação e sem avançar `nextRunDate`.
- **Conta financeira `INACTIVE` ou `accountId === null`:** Pular a regra sem gerar transação e sem avançar `nextRunDate`.
- **Categoria `INACTIVE`:** Gerar a transação normalmente com **`categoryId = null`** (sem categoria).

### 2.8. Notificações In-App
- **Escolha:** Disparar notificação in-app na categoria `FINANCE` com novo tipo `RECURRING_TRANSACTION_GENERATED`, respeitando `notification_preferences.financeEnabled`, de forma *best-effort* (falha de notificação nunca faz rollback da transação criada), com `dedupeKey` determinística por `(recurringId, occurrenceDate)` e link para `/transactions`.

### 2.9. Processamento Manual sob Demanda por Card (`POST /api/v1/recurring-transactions/:recurringId/process-now`)
- **Motivação:** Permitir que o usuário adiante ou lance manualmente a próxima ocorrência (`nextRunDate`) de qualquer recorrência `ACTIVE` no momento que desejar (mesmo antes do vencimento).
- **Comportamento:**
  - Protegido por `authenticate` + `validateCsrf` + isolamento estrito por `userId` (anti-IDOR).
  - Aceita apenas recorrências `ACTIVE` e não excluídas (`409 Conflict` se `INACTIVE` ou `CLOSED`; `404` se inexistente/excluída/de outro usuário).
  - Valida que a conta vinculada existe e está `ACTIVE` (`409 Conflict` caso `accountId === null` ou conta `INACTIVE`). Se a categoria vinculada estiver `INACTIVE`, lança a transação com `categoryId = null`.
  - Processa **exatamente 1 ocorrência** — a `nextRunDate` atual — dentro de uma única transação atômica com lock `FOR UPDATE` na linha da recorrência:
    - Cria a `Transaction` já com status **`CONFIRMED`**, `confirmedAt = now`, `transactionDate = hoje` (`America/Sao_Paulo`, data efetiva da movimentação), `recurringTransactionId = recurring.id` e `recurrenceOccurrenceDate = recurring.nextRunDate` (data da parcela do ciclo, garantindo que o cron não gere novamente quando aquela data chegar);
    - Atualiza atomicamente `account.currentBalance` (soma `amount` se `INCOME`, subtrai `amount` se `EXPENSE`);
    - Se já existir transação para `(recurringId, nextRunDate)` (ex.: concorrência ou ocorrência já processada), retorna `409 Conflict` sem duplicar nem movimentar saldo;
    - Avança `nextRunDate` para a próxima data calculada preservando a âncora civil de `startDate` — ou muda a recorrência para **`CLOSED`** caso a próxima data ultrapasse `endDate`.
  - Pós-commit (best-effort): se for despesa confirmada com categoria ativa, aciona `notificationsService.checkBudgetThresholdsForExpense(...)`.
  - Retorna `201 Created` com `{ recurringTransaction, transaction }` contendo a regra atualizada e a transação recém-confirmada.

---

## 3. Critérios de Aceite

- [ ] Migration SQL versionada (com `down.sql`) adicionando `CLOSED` em `RecurringTransactionStatus`, `RECURRING_TRANSACTION_GENERATED` em `NotificationType` (fora de bloco transacional com `IF NOT EXISTS`) e colunas/índice único `(recurring_transaction_id, recurrence_occurrence_date)` em `transactions`.
- [ ] `yarn prisma:validate` e `yarn prisma:generate` passando sem erros.
- [ ] Calculadora pura de datas preservando âncora civil de `startDate` em `DAILY`, `WEEKLY`, `MONTHLY` e `YEARLY` (incluindo dia 29/30/31 e ano bissexto).
- [ ] Processamento em lotes de `100` via cursor `(next_run_date, id) > (lastNextRunDate, lastId)` no índice parcial, concorrência controlada de `5` por vez, lock por linha em transação e tratamento idempotente de `P2002`.
- [ ] Regras de entidades inativas (`user INACTIVE` pula, `account INACTIVE/null` pula, `category INACTIVE` gera com `categoryId = null`) cobertas por testes.
- [ ] Transição automática para `CLOSED` ao ultrapassar `endDate`, bloqueio de edição/desativação/reativação em `CLOSED` (`409`) e exposição de `closedCount` no resumo de listagem.
- [ ] Geração imediata ao criar recorrência com `startDate <= hoje` (`America/Sao_Paulo`).
- [ ] Endpoint `POST /api/v1/recurring-transactions/:recurringId/process-now` criando transação `CONFIRMED`, movimentando `account.currentBalance` atomicamente, avançando `nextRunDate` (ou encerrando em `CLOSED`), respeitando idempotência (`recurrenceOccurrenceDate = nextRunDate`) e avaliando alertas de orçamento.
- [ ] Scheduler diário às `03:00` (`America/Sao_Paulo`) registrado em `server.ts` + script CLI `yarn recurring:process` retornando resumo JSON.
- [ ] Emissão de notificação in-app `RECURRING_TRANSACTION_GENERATED` (categoria `FINANCE`, deduplicada).
- [ ] `TransactionResponseDto` e endpoints de transações/dashboard expondo `recurringTransactionId` e `recurrenceOccurrenceDate`; documentação OpenAPI 3.1 e `swagger.routes.test.ts` atualizados (incluindo a nova rota `process-now`).
- [ ] Suíte de testes unitários e HTTP passando + `yarn tsc --noEmit` limpo em `src/` e testes tocados.
