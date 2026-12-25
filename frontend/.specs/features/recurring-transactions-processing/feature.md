# Feature Frontend — Selo de Transação Recorrente e Status `Encerrada` (`recurring-transactions-processing`)

> **Status da spec:** Pronta para revisão e aprovação antes da implementação.
> **Branch:** `feat/recurring-transactions-processing`

## 1. Objetivo

Refletir no frontend o processamento automático das recorrências sem poluir a interface:
1. Exibir um **selo discreto `"Recorrente"`** nas transações originadas por uma regra recorrente (`recurringTransactionId !== null`);
2. Suportar o novo status **`CLOSED` ("Encerrada")** na tela `/recurring-transactions` (filtros, cards, contadores e ações bloqueadas);
3. Sincronizar o cache do TanStack Query quando uma recorrência criada com `startDate <= hoje` gerar imediatamente sua primeira transação pendente.

---

## 2. Comportamento Esperado

### 2.1. Selo discreto `"Recorrente"` nas Transações
- **Critério:** Sempre que uma transação possuir `recurringTransactionId !== null`.
- **Onde exibir:**
  - **Tela `/transactions` (`TransactionsTable`):** tanto na visão de cards (mobile/tablet) quanto na tabela (desktop `xl:`), próximo ao título/status da movimentação, com visual discreto (ícone `Repeat` + texto `"Recorrente"`, badge sutil em tom neutro/secundário que não compete visualmente com `Pendente`/`Confirmada` nem com o valor).
  - **Modal de detalhes da transação (`TransactionDetailDialog`):** exibir a origem `"Gerada automaticamente por recorrência"` (com a data de ocorrência quando disponível).
  - **Home (`DashboardRecentTransactionsCard` e `DashboardPendingCard`) e Detalhe da Conta (`AccountPreviewPanel` / `AccountDetailView`):** exibir o mesmo selo compacto/discreto `"Recorrente"` (ou chip compacto `Repeat` + `"Recorrente"`) mantendo o alinhamento mobile sem causar quebra ou overflow horizontal.

### 2.2. Status `CLOSED` ("Encerrada") em `/recurring-transactions`
- **Catálogo (`recurring-catalog.ts`):**
  - Adicionar `CLOSED` ao tipo `RecurringTransactionStatus` e a `RECURRING_STATUS_META` com rótulo **"Encerrada"** e variante visual neutra/secundária (distinta de `"Ativa"` verde e `"Inativa"` âmbar/warning).
- **Filtro e resumo:**
  - Incluir a opção **"Encerradas"** (`CLOSED`) no filtro de status de `/recurring-transactions`;
  - Consumir `closedCount` retornado em `meta` (quando exibido no resumo).
- **Cards (`RecurringTransactionsGrid`):**
  - Para regras `CLOSED`:
    - Exibir badge **"Encerrada"**;
    - Exibir `"Última ocorrência: DD/MM/YYYY"` em vez de `"Próxima ocorrência"` (pois a regra já chegou ao fim da `endDate`);
    - Ocultar os botões de **Editar** e **Desativar/Reativar**, mantendo apenas **Excluir** (exclusão lógica).

### 2.3. Botão **"Processar agora"** em cada card de recorrência ativa + Modal de Confirmação
- **Visibilidade:** Exibido em cada card da tela `/recurring-transactions` exclusivamente quando `status === "ACTIVE"` (oculto em regras `INACTIVE` e `CLOSED`).
- **Ação:** Ao clicar em **"Processar agora"**, abre um **modal de confirmação** dedicado antes de chamar `POST /api/v1/recurring-transactions/:recurringId/process-now`, exibindo claramente:
  - Nome da recorrência, conta vinculada e valor formatado (receita/despesa);
  - Aviso explícito de que o lançamento será criado já **confirmado na data de hoje**, movimentando imediatamente o saldo da conta;
  - A ocorrência do ciclo que será quitada (`nextRunDate` atual) e a próxima data calculada para o ciclo seguinte — ou aviso destacado de que esta é a **última ocorrência** e a recorrência será marcada como **Encerrada (`CLOSED`)**.
- **Pós-confirmação:**
  - Atualiza a listagem de recorrências (exibindo o novo `nextRunDate` ou status `Encerrada`), invalida as queries de contas (`queryKeys.accounts.all`), dashboard (`queryKeys.dashboard.all`) e atualiza notificações (`refreshNotifications({ force: true })`), exibindo toast de sucesso claro.

### 2.4. Sincronização de Cache na Criação Imediata
- Ao criar uma recorrência em `/recurring-transactions`:
  - Invalidar também as queries afetadas (`queryKeys.dashboard.all` e notificações / transações quando aplicável) caso `startDate <= hoje`, garantindo que a transação pendente recém-gerada e a notificação in-app apareçam imediatamente ao navegar para a Home ou Transações.

### 2.5. Notificação In-App (`NotificationsBell`)
- Garantir que o novo tipo `RECURRING_TRANSACTION_GENERATED` seja renderizado com ícone adequado (`Repeat` na categoria `FINANCE`) e navegue para `/transactions` ao clicar.

---

## 3. Critérios de Aceite

- [ ] Selo discreto `"Recorrente"` visível em transações geradas por recorrência sem causar overflow em `360px` nem competir com o status `Pendente`.
- [ ] Status `CLOSED` ("Encerrada") suportado nos tipos, filtros e cards de `/recurring-transactions`, sem botões de edição/ativação/processar em regras encerradas.
- [ ] Botão `"Processar agora"` presente apenas nos cards `ACTIVE`, abrindo modal de confirmação com prévia de impacto no saldo e próxima ocorrência (ou encerramento `CLOSED`), atualizando lista e invalidando cache de contas/dashboard/notificações após confirmar.
- [ ] Criação de recorrência para hoje atualiza corretamente a UI e invalida cache do dashboard/notificações.
- [ ] Notificações do tipo `RECURRING_TRANSACTION_GENERATED` exibem ícone coerente no `NotificationsBell`.
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` e `yarn build` passando com zero erros.
