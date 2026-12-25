# Design Técnico Frontend — Selo de Transação Recorrente e Status `Encerrada`

## 1. Tipos e Serviços

- **`frontend/services/transactions.service.ts`:**
  - Adicionar `recurringTransactionId: string | null` e `recurrenceOccurrenceDate: string | null` em `TransactionDto`.
- **`frontend/services/dashboard.service.ts`:**
  - Adicionar `recurringTransactionId?: string | null` e `recurrenceOccurrenceDate?: string | null` nos itens de `recentTransactions` e `pendingTransactions`.
- **`frontend/services/recurring-transactions.service.ts`:**
  - Expandir `RecurringTransactionStatus` para `"ACTIVE" | "INACTIVE" | "CLOSED"`;
  - Adicionar `closedCount: number` em `ListRecurringTransactionsMetaDto`;
  - Adicionar método `processNow(recurringId: string): Promise<{ recurringTransaction: RecurringTransactionDto; transaction: TransactionDto }>` chamando `POST /api/v1/recurring-transactions/${encodeURIComponent(recurringId)}/process-now`.
- **`frontend/services/notifications.service.ts`:**
  - Adicionar `"RECURRING_TRANSACTION_GENERATED"` à união `NotificationType`.

---

## 2. Componentes Impactados

### 2.1. Componente Reutilizável de Selo Discreto
- Criar micro-componente ou helper compartilhado (ex.: `RecurringOriginBadge` em `frontend/components/transactions/transaction-catalog.ts` ou arquivo dedicado) renderizando:
  - `<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/70 bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"><Repeat className="size-2.5" aria-hidden="true" />Recorrente</span>`
  - Garantindo contraste acessível em temas claro e escuro, sem quebra de linha (`whitespace-nowrap shrink-0`) e sem inflar a altura das linhas no mobile (`360px`).

### 2.2. Pontos de Exibição do Selo
1. `frontend/components/transactions/transactions-table.tsx` (cards mobile/tablet e linhas desktop `xl:`).
2. `frontend/components/transactions/transaction-detail-dialog.tsx` (bloco informativo de origem recorrente + `recurrenceOccurrenceDate` formatada em `DD/MM/YYYY`).
3. `frontend/components/dashboard/dashboard-recent-transactions-card.tsx` e `frontend/components/dashboard/dashboard-pending-card.tsx`.
4. `frontend/components/accounts/account-preview-panel.tsx` e `frontend/components/accounts/account-detail-view.tsx`.

### 2.3. Tela `/recurring-transactions`
- `frontend/components/recurring-transactions/recurring-catalog.ts`:
  - Expandir `RECURRING_STATUS_META` com `CLOSED: { label: "Encerrada", badgeVariant: "neutral" }` (ou equivalente suportado por `Badge`);
  - Adicionar helper puro `previewNextOccurrenceDate(startDate, currentDate, frequency, interval)` (espelhando a aritmética civil do backend) para pré-visualizar no modal de confirmação a próxima data ou encerramento (`endDate`).
- `frontend/components/recurring-transactions/recurring-process-now-dialog.tsx` *(novo)*:
  - Modal de confirmação responsivo com `cursor-pointer` nos botões, mostrando nome, conta, valor com sinal, aviso de lançamento imediato **confirmado** (movimentando o saldo hoje), ocorrência atual (`nextRunDate`) e próxima ocorrência prevista (ou destaque de encerramento como **Encerrada**).
- `frontend/components/recurring-transactions/recurring-transactions-grid.tsx`:
  - Detectar `isClosed = item.status === "CLOSED"`;
  - Trocar rótulo `"Próxima ocorrência"` por `"Última ocorrência"` quando `isClosed`;
  - Exibir botão **"Processar agora"** (com ícone `Play` / `Zap` e `cursor-pointer`) apenas quando `item.status === "ACTIVE"`;
  - Renderizar botões de editar e desativar/reativar apenas quando `!isClosed`, mantendo botão de excluir com `cursor-pointer`.
- `frontend/app/(app)/recurring-transactions/page.tsx`:
  - Adicionar `"Encerradas"` (`CLOSED`) no filtro de status;
  - Integrar o estado do `RecurringProcessNowDialog`, chamando `recurringTransactionsService.processNow(item.id)` na confirmação e invalidando `queryKeys.accounts.all`, `queryKeys.dashboard.all` e `refreshNotifications({ force: true })` (além de recarregar a lista);
  - Após criação bem-sucedida de recorrência, invalidar queries do dashboard (`invalidateDashboard(queryClient)`) e disparar `refreshNotifications({ force: true })` quando `startDate` for menor ou igual à data local de hoje.

### 2.4. Sino de Notificações
- `frontend/components/notifications/notifications-bell.tsx`:
  - Mapear `RECURRING_TRANSACTION_GENERATED` ao ícone `Repeat` (mantendo paleta da categoria `FINANCE`).
