# Tasks — Tela de transações recorrentes (`/recurring-transactions`)

## 1. Camada de Serviço e Catálogo

- [x] Criar `frontend/services/recurring-transactions.service.ts` com DTOs (`RecurringTransactionDto`, `CreateRecurringTransactionPayload`, `UpdateRecurringTransactionPayload`, `ListRecurringTransactionsMetaDto`) e métodos `list`, `getById`, `create`, `update`, `deactivate`, `reactivate` e `remove`.
- [x] Criar `frontend/components/recurring-transactions/recurring-catalog.ts` com `RECURRENCE_PRESETS`, `RECURRING_STATUS_META`, opções de unidade (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`), helper `resolvePresetKey(frequency, interval)`, `formatRecurrenceCadence(frequency, interval)`, `formatCivilDate(dateString)` e `extractCivilDateDay(dateString)`.

## 2. Componentes da Tela

- [x] Criar `frontend/components/recurring-transactions/recurring-transactions-grid.tsx` renderizando exclusivamente a grade responsiva de cards em todas as larguras de tela (`status`, `categoria`, `próxima ocorrência`, `início`, `encerramento` opcional, `intervalo`, `valor`, conta/descrição e botões `Editar`, `Desativar/Reativar` e `Excluir`) + estados de carregamento e vazio.
- [x] Criar `frontend/components/recurring-transactions/recurring-transaction-form-dialog.tsx` espelhando o padrão modal de `CategoryFormDialog` (criação e edição), com seletor `Receita/Despesa`, seleção por presets + modo `"Personalizada..."` inline, campos de data civil e dica para dias `29–31`.
- [x] Adicionar confirmação segura para exclusão lógica (`Dialog` de confirmação antes do `DELETE /api/v1/recurring-transactions/:recurringId`).

## 3. Página e Integração

- [x] Implementar `frontend/app/recurring-transactions/page.tsx` com cabeçalho, métricas (`AccountMetricCard`: `activeCount`, `totalActiveIncome`, `totalActiveExpense`, `inactiveCount`), filtro de status (`Ativas`, `Inativas`, `Todas`), busca textual, filtros por tipo/conta, ordenação, paginação, toggle `hideValues` e integração com `recurringTransactionsService`.

## 4. Verificação

- [x] Validar `yarn lint` (`LINT_EXIT=0`), `yarn tsc --noEmit` (`TSC_EXIT=0`) e `yarn build` (`BUILD_EXIT=0`) em `frontend/`.
- [x] Conferir visualmente responsividade em `320px`, `375px`, `768px` e desktop com o backend em execução (QA Playwright: 39/39 verificações aprovadas, incluindo ajuste de `@container` no grid para eliminar sobreposição em tablet `768px`).
