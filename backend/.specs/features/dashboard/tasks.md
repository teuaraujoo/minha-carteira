# Tasks — Módulo `dashboard` (Backend)

- [x] **T-BE-01 — Domínio e contratos de dashboard:**
  - Criar `domain/enums/dashboard.enums.ts` (`DashboardPendingDueState`);
  - Criar `domain/interfaces/dashboard.interfaces.ts` e `domain/interfaces/dashboard-repository.interface.ts`;
  - Criar `domain/services/dashboard-metrics.calculator.ts` (resolução de competência UTC, janela contígua de meses, variação `MoM`, classificação `OVERDUE`/`TODAY`/`UPCOMING`, arredondamento monetário seguro).
- [x] **T-BE-02 — Repositório Prisma (`PrismaDashboardRepository`):**
  - Implementar `findActiveAccounts`, `aggregateConfirmedMonthlyTotals` (usando `Prisma.sql` parametrizado — sem `$queryRawUnsafe`), `getPendingSummaryAndItems` e `findRecentTransactions`, sempre filtrando por `userId` e `deletedAt: null`.
- [x] **T-BE-03 — Aplicação (`DashboardService`, DTOs e Mapper):**
  - Criar `application/dto/dashboard.dto.ts` e `application/mappers/dashboard.mapper.ts`;
  - Implementar `DashboardService.getDashboard` orquestrando `IDashboardRepository` + `BudgetsService.listBudgets` via `Promise.all` (reutilizando as regras de orçamento sem duplicação).
- [x] **T-BE-04 — Camada HTTP e Composition Root:**
  - Criar `presentation/schemas/dashboard.schemas.ts` (Zod `.strict()`, `competence`, `months`), `presentation/controllers/dashboard.controller.ts`, `presentation/routes/dashboard.routes.ts` e `index.ts`;
  - Registrar `dashboardRouter` em `backend/src/app/app.ts` e `backend/src/app/compositon-root.ts`;
  - Adicionar evento `"dashboard.queried"` em `backend/src/shared/application/logging/app-logger.ts` (sem expor valores financeiros).
- [x] **T-BE-05 — Testes e validação:**
  - Criar `test/dashboard/dashboard-metrics.calculator.test.ts`, `test/dashboard/dashboard.service.test.ts` e `test/dashboard/dashboard.routes.test.ts`;
  - Executar testes de `dashboard` e `budgets` + checar `tsc --noEmit` nos arquivos tocados.
