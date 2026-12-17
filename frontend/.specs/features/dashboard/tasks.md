# Tasks — Tela Home / Dashboard (`/`, Frontend)

- [x] **T-FE-01 — Serviço HTTP e tipos (`dashboard.service.ts`):**
  - Criar `frontend/services/dashboard.service.ts` tipando `DashboardResponseDto` e implementando `dashboardService.getDashboard({ competence, months })` sobre `apiClient`.
- [x] **T-FE-02 — Catálogo e cards de KPI:**
  - Criar `frontend/components/dashboard/dashboard-catalog.ts` e `dashboard-kpi-cards.tsx` (Saldo consolidado, Receitas do mês com variação `MoM`, Despesas do mês com variação `MoM`, suporte a `hideValues`).
- [x] **T-FE-03 — Gráfico Fluxo Mensal e Saldo por Conta:**
  - Criar `frontend/components/dashboard/dashboard-monthly-flow-chart.tsx` usando `recharts` + `@/components/ui/chart` (6 meses, tooltip com resultado líquido, respeitando `hideValues`);
  - Criar `frontend/components/dashboard/dashboard-accounts-card.tsx` (lista de contas ativas com links para `/accounts/[accountId]` e `/accounts`).
- [x] **T-FE-04 — Orçamentos, Compromissos Pendentes e Últimas Movimentações:**
  - Criar `frontend/components/dashboard/dashboard-budgets-card.tsx` (resumo + top 5 categorias + link `/budgets`);
  - Criar `frontend/components/dashboard/dashboard-pending-card.tsx` (totais + até 6 pendentes com `OVERDUE`/`TODAY`/`UPCOMING` + link `/transactions`);
  - Criar `frontend/components/dashboard/dashboard-recent-transactions-card.tsx` (até 6 últimas movimentações + link `/transactions`).
- [x] **T-FE-05 — Página Home (`app/page.tsx`), Skeleton e Validação:**
  - Criar `frontend/components/dashboard/dashboard-skeleton.tsx`;
  - Implementar `frontend/app/page.tsx` com `@container`, navegador mensal (`YYYY-MM`, sem filtro de conta), toggle de privacidade, loading/empty/error states;
  - Garantir `yarn lint`, `yarn tsc --noEmit` e `yarn build` sem erros nem warnings.
