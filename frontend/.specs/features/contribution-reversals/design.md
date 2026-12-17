# Design Técnico (Frontend) — Modal de Impacto/Estorno + Segurança `goalId`

## 1. Componente `TransactionDeleteDialog`
- Arquivo: `frontend/components/transactions/transaction-delete-dialog.tsx`
- Seguir exatamente o padrão sem `setState` síncrono em `useEffect` (evitando erro `react-hooks/set-state-in-effect` do React Compiler/ESLint) usado em `frontend/components/categories/category-delete-dialog.tsx`:
  - Guardar `{ transactionId, data, error }` em `impactState` e derivar `isLoadingImpact = Boolean(transaction) && impactState?.transactionId !== transaction.id`.
  - Proteger com flag `active = true` no cleanup do `useEffect`.
  - Desabilitar fechamento durante `isDeleting`.
  - Usar cores semânticas já consolidadas no projeto (`border-amber-500/40 bg-amber-500/10` para aviso de risco com confirmação permitida; `border-destructive/40 bg-destructive/10 text-destructive` com `role="alert"` para bloqueio em grupo encerrado ou erro de rede).

## 2. Exibição de `REVERSAL` em Metas e Grupos
- `GoalDetailPage` (`frontend/app/goals/[goalId]/page.tsx`) e `GroupDetailPage` (`frontend/app/groups/[groupId]/page.tsx`):
  - Para `item.kind === "REVERSAL"`:
    - Badge `variant="destructive"` (ou estilo `bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30`) com texto `"Estorno"`.
    - Valor formatado como `-{formatCurrencyBRL(item.amount)}` em `text-destructive`.
  - Para `item.kind === "CONTRIBUTION"` (ou fallback):
    - Valor formatado como `+{formatCurrencyBRL(item.amount)}` em estilo positivo existente.

## 3. Validação UUID em `/goals/[goalId]`
- Constante `UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`.
- Derivar `const isValidGoalId = UUID_PATTERN.test(goalId)`.
- No `useEffect` e em `loadData`, retornar imediatamente se `!isValidGoalId` (e derivar `effectiveLoading = isValidGoalId && loading` para não precisar de `setLoading(false)` síncrono dentro do `useEffect` — mantendo `yarn lint` 100% limpo!).
