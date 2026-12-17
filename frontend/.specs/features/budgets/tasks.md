# Tasks — Tela de orçamentos (`/budgets`) e alerta de exclusão em `/categories`

## 1. Camada de Serviço e Catálogo

- [x] Criar `frontend/services/budgets.service.ts` com DTOs (`BudgetDto`, `ListBudgetsMetaDto`, `CreateBudgetPayload`, `UpdateBudgetPayload`, `CopyPreviousBudgetsResponseDto`) e métodos `list`, `getById`, `create`, `copyPrevious`, `update` e `remove`.
- [x] Adicionar `CategoryDeletionImpactDto` e `getCategoryDeletionImpact(categoryId)` em `frontend/services/categories.service.ts`.
- [x] Criar `frontend/components/budgets/budget-catalog.ts` com metadados de `BudgetAlertStatus` (`ON_TRACK`, `WARNING`, `EXCEEDED`), formatador de competência (`Dezembro 2026`), helpers de navegação mês anterior/próximo e constante `BUDGET_WARNING_THRESHOLD_PERCENT = 80`.

## 2. Componentes da Tela `/budgets`

- [x] Criar `frontend/components/budgets/budgets-grid.tsx` renderizando grade responsiva de cards em `@container`, barra de progresso acessível (`role="progressbar"`), exibição separada de `pendingAmount`, observações e ações `Editar` / `Excluir`.
- [x] Criar `frontend/components/budgets/budget-form-dialog.tsx` com `NumericFormat` (`react-number-format`) sem ambiguidade BRL, filtro de categorias ativas ainda não orçadas no mês (na criação), categoria/competência somente leitura na edição, campo `notes` (até 300 chars) e banner de erro `role="alert"`.
- [x] Implementar `frontend/app/budgets/page.tsx` com navegador mensal, botão `Copiar mês anterior`, métricas (`AccountMetricCard`), busca com debounce (`300ms`, `maxLength=80`), filtros por status, ordenação, paginação segura, toggle `hideValues` e modal de confirmação de exclusão.
- [x] Garantir título `"/budgets": "Orçamentos"` no mapa `pageTitles` de `frontend/components/app-shell.tsx` (se ainda não estiver mapeado).

## 3. Alerta de Exclusão com Contagem em `/categories`

- [x] Criar `frontend/components/categories/category-delete-dialog.tsx` consultando `getCategoryDeletionImpact` e exibindo os efeitos e contagens exatas (`linkedTransactionsCount`, `linkedBudgetsCount`, `linkedActiveRecurringCount`).
- [x] Integrar `CategoryDeleteDialog` em `frontend/app/categories/page.tsx` substituindo a exclusão direta.

## 4. Verificação

- [x] Executar `yarn lint` (`LINT_EXIT=0`), `yarn tsc --noEmit` (`TSC_EXIT=0`) e `yarn build` (`BUILD_EXIT=0`) em `frontend/` sem erros nem warnings.
- [ ] Validar fluxo completo E2E no navegador com a migration `20261206032000_create_budgets_table` aplicada no banco de desenvolvimento.
