# Feature Frontend — Renovação Automática de Orçamentos (`budget-auto-renewal`)

> **Status da spec:** Aprovada para implementação bloco a bloco.
> **Branch:** `feat/budget-auto-renewal`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-budget-auto-renewal`

## 1. Objetivo

Disponibilizar na interface de **Orçamentos (`/budgets`)** o controle simples e claro para ativar ou desativar a **repetição mensal automática** de cada orçamento, além de indicar visualmente nos cards quais orçamentos estão configurados para se repetir automaticamente na virada do mês.

---

## 2. Experiência do Usuário

### 2.1. Formulário de Orçamento (`BudgetFormDialog`)
- Tanto na criação quanto na edição de um orçamento, exibir um bloco acessível com toggle (`role="switch"`, `aria-checked`) rotulado **"Repetir todo mês"**.
- Texto de apoio curto abaixo do rótulo: *"Renova automaticamente este limite na virada do mês enquanto a categoria estiver ativa."*
- Padrão na criação: **desativado (`false`)**. Na edição: reflete o valor atual (`budgetToEdit.autoRenew`).
- Alterar o toggle na edição e salvar envia `autoRenew` no `PATCH /api/v1/budgets/:budgetId` sem exigir alteração de limite ou observação.

### 2.2. Grade de Orçamentos (`BudgetsGrid`)
- Quando `budget.autoRenew === true`, exibir no card do orçamento uma indicação discreta e legível (ícone `Repeat` + `"Repete todo mês"` ou `"Mensal"`, com estilo neutro/teal que não compete com os badges de alerta `Atenção` / `Estourado`).
- Orçamentos com `autoRenew === false` permanecem limpos, sem badge extra.

### 2.3. Compatibilidade com a Home Dashboard
- Nenhuma poluição adicional no card enxuto da Home (`DashboardBudgetsCard`); a renovação automática acontece transparentemente via backend quando o usuário abre a Home ou `/budgets` na virada do mês.

---

## 3. Critérios de Aceite

- [ ] `budgetsService` tipa e envia/recebe `autoRenew` em `BudgetDto`, `CreateBudgetPayload` e `UpdateBudgetPayload`.
- [ ] `BudgetFormDialog` possui toggle acessível **"Repetir todo mês"** funcional em criação e edição, mantendo `Button` com `loading`, responsividade mobile (`360px+`) e prevenção de zoom.
- [ ] `BudgetsGrid` destaca discretamente orçamentos com `autoRenew === true` em light e dark mode.
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` (0 erros e 0 warnings) e `yarn build` passando.
