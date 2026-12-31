# Design Técnico Frontend — Transferências Internas, Recorrências Internas e Aportes Híbridos em Metas (`internal-transfers-and-hybrid-goals`)

## 1. Camada de Serviços e Tipagem (`frontend/services/`)

- **`frontend/services/transactions.service.ts`:**
  - `TransactionKind = "INCOME" | "EXPENSE" | "TRANSFER"` (alinhado ao backend);
  - `TransactionDto` adiciona `destinationAccountId: string | null`;
  - `CreateTransactionPayload` adiciona `destinationAccountId?: string | null`;
  - `ListTransactionsParams.type` aceita `"INCOME" | "EXPENSE" | "TRANSFER"`.
- **`frontend/services/dashboard.service.ts`:**
  - `DashboardTransactionItemDto` adiciona `destinationAccountId?: string | null` e `destinationAccountName?: string | null`, e `type: "INCOME" | "EXPENSE" | "TRANSFER"`.
- **`frontend/services/recurring-transactions.service.ts`:**
  - `RecurringTransactionType = "INCOME" | "EXPENSE" | "TRANSFER"`;
  - `RecurringTransactionDto`, `CreateRecurringTransactionPayload` e `UpdateRecurringTransactionPayload` adicionam `destinationAccountId?: string | null`.
- **`frontend/services/goals.service.ts`:**
  - Novo tipo `GoalContributionMode = "EXPENSE" | "TRANSFER" | "RECORD_ONLY"`;
  - `GoalContributionDto` adiciona `mode: GoalContributionMode`, `accountId: string | null`, `accountName: string | null`, `destinationAccountId: string | null`, `destinationAccountName: string | null`, `isReversed: boolean`;
  - `CreateGoalContributionPayload` atualiza para suportar `mode?: GoalContributionMode`, `accountId?: string | null`, `destinationAccountId?: string | null`, `categoryId?: string | null`;
  - Novo método `reverseContribution(goalId: string, contributionId: string): Promise<ReverseGoalContributionResultDto>` chamando `POST /api/v1/goals/${goalId}/contributions/${contributionId}/reverse`.

---

## 2. Componentes de Transações e Dashboard

- **`frontend/components/transactions/transaction-form-dialog.tsx`:**
  - Evoluir `transactionFormSchema` para `kind: z.enum(["INCOME", "EXPENSE", "TRANSFER"])` e `destinationAccountId: z.string().trim()` com `.superRefine` validando destino obrigatório e diferente de `accountId` quando `kind === "TRANSFER"`;
  - Seletor em 3 colunas (`Receita` | `Despesa` | `Transferência`) com `ArrowLeftRight`;
  - Quando `kind === "TRANSFER"`: renderizar seletor de **Conta de origem** + botão de troca rápida + **Conta de destino** (filtrando ou alertando duplicidade, exibindo saldo das contas); ao trocar para `TRANSFER`, pré-selecionar a categoria ativa cujo nome normalizado seja `"transferências"` se o usuário ainda não escolheu manualmente outra categoria.
- **`frontend/app/(app)/transactions/page.tsx`:**
  - Adicionar botão/ação para abrir modal já em `"TRANSFER"` e incluir `"TRANSFER"` no filtro de tipo (se existente) e no recarregamento de `accounts` após criação/confirmação/exclusão.
- **`frontend/components/transactions/transactions-table.tsx` e `transaction-detail-dialog.tsx`:**
  - Tratar `tx.type === "TRANSFER"` com estilo visual dedicado (`bg-secondary/12 text-secondary dark:bg-accent/15 dark:text-accent`, ícone `ArrowLeftRight`, label `"Transferência"`), exibindo `Origem → Destino` com a cor de ambas as contas;
  - Passar `destinationAccount` para `TransactionDetailDialog` exibindo ambos os cartões **Conta de origem** e **Conta de destino** e botão `"Confirmar transferência"` quando `PENDING`.
- **Dashboard (`frontend/components/dashboard/`):**
  - Atualizar componentes que renderizam `recentTransactions` e `pendingTransactions` para tratar `type === "TRANSFER"` (ícone `ArrowLeftRight`, cor teal/ciano neutra e subtítulo `Origem → Destino`).

---

## 3. Componentes de Recorrências (`frontend/components/recurring-transactions/` e `/recurring-transactions`)

- **`recurring-transaction-form-dialog.tsx`:**
  - Evoluir `recurringFormSchema` para `type: z.enum(["INCOME", "EXPENSE", "TRANSFER"])` + `destinationAccountId: z.string().trim()`, validando em `.superRefine` que `destinationAccountId` é obrigatório e diferente de `accountId` quando `type === "TRANSFER"`;
  - Ao selecionar `TRANSFER` na criação, pré-selecionar categoria ativa `"Transferências"` (se disponível) e sugerir segunda conta ativa diferente da origem;
  - Ao salvar, enviar `destinationAccountId: values.type === "TRANSFER" ? values.destinationAccountId : null`.
- **Listagem e cards (`/recurring-transactions/page.tsx` e componentes auxiliares):**
  - Exibir badge/ícone de `"Transferência"` e rota `Origem → Destino`;
  - Incluir `"TRANSFER"` no filtro por tipo;
  - Em `"Processar agora"`, invalidar também `accounts` e `dashboard` (já feito ou garantir invalidação completa).

---

## 4. Componentes de Metas (`frontend/components/goals/` e `/goals/[goalId]`)

- **`frontend/components/goals/goal-contribution-dialog.tsx`:**
  - Adicionar estado `mode: GoalContributionMode` com 3 opções visuais claras:
    - `"RECORD_ONLY"` — **Apenas registrar** (`PiggyBank` / `BookmarkCheck`)
    - `"TRANSFER"` — **Transferir** (`ArrowLeftRight`)
    - `"EXPENSE"` — **Despesa** (`ArrowDownLeft`)
  - Campos dinâmicos por modo:
    - `RECORD_ONLY`: seletor opcional **"Conta de referência (opcional)"** com opção `"NONE"` (`"Nenhuma conta"`) e destaque para contas `INVESTMENT`, explicando que o saldo não será debitado nem será criada transação;
    - `TRANSFER`: **Conta de origem** + **Conta de destino** (obrigatórias e distintas, exibindo saldo atual de cada conta), explicando que move o saldo sem contar como despesa mensal;
    - `EXPENSE`: **Conta de origem** (obrigatória, exibindo saldo atual), explicando que debita a conta e cria despesa confirmada.
  - Botão submit desabilitado apenas quando o modo exigir contas indisponíveis (ex.: `RECORD_ONLY` funciona mesmo com `0` contas cadastradas; `TRANSFER` exige pelo menos 2 contas ativas).
- **`frontend/app/(app)/goals/[goalId]/page.tsx`:**
  - Renderizar badges por modo (`Somente registro`, `Transferência`, `Despesa`, `Estorno`), conta origem/destino ou `"Sem conta vinculada"`;
  - Para contribuições `kind === "CONTRIBUTION"`, `mode === "RECORD_ONLY"`, `transactionId === null`, `!isReversed` e `goal.status !== "CONVERTED"`: renderizar botão **"Estornar"** com diálogo de confirmação (botão com `loading={reversing}`), chamando `goalsService.reverseContribution(goalId, contribution.id)` e recarregando a meta + gráfico + `invalidateAfterGoalMutation`.

---

## 5. Plano de Blocos de Entrega (Commits separados na branch `feat/internal-transfers-and-hybrid-goals`)

- **Bloco A (`T-BE-01`):** Schema Prisma, Migration SQL idempotente (`ALTER TYPE` seguro + `BEGIN; ... COMMIT;`) + `down.sql` e atualização de `GroupContribution` nullable `accountId`.
- **Bloco B (`T-BE-02`):** Transferências internas no módulo `transactions` + proteções em `accounts` (`countLinkedTransactions`, `deleteByIdAndUserId`, `getDetailMetrics`) e `dashboard` + testes unitários/HTTP.
- **Bloco C (`T-BE-03`):** Transferências internas em `recurring-transactions` (CRUD, processamento cron `PENDING`, `processNow` `CONFIRMED` nos 2 saldos e notificação) + testes.
- **Bloco D (`T-BE-04`):** Aportes híbridos em `goals` (`RECORD_ONLY`, `TRANSFER`, `EXPENSE`), endpoint de estorno direto `/reverse`, compatibilidade `groups/from-goal`, OpenAPI 3.1 (120 rotas em `swagger.routes.test.ts`) + testes.
- **Bloco E (`T-FE-01`):** Frontend de Transferências Internas (`/transactions` + Dashboard) e Recorrências Internas (`/recurring-transactions`).
- **Bloco F (`T-FE-02`):** Frontend de Aportes Híbridos e Estorno em Metas (`/goals/[goalId]` + `GoalContributionDialog`) + validação final (`typegen`, `tsc`, `lint`, `build`).
