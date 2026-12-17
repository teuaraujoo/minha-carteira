# SDD — Módulo `dashboard` (Backend BFF)

## 1. Arquitetura do módulo

Localização: `backend/src/modules/dashboard/`

```text
backend/src/modules/dashboard/
├── index.ts
├── domain/
│   ├── enums/
│   │   └── dashboard.enums.ts
│   ├── interfaces/
│   │   ├── dashboard.interfaces.ts
│   │   └── dashboard-repository.interface.ts
│   └── services/
│       └── dashboard-metrics.calculator.ts
├── application/
│   ├── dto/
│   │   └── dashboard.dto.ts
│   ├── mappers/
│   │   └── dashboard.mapper.ts
│   └── services/
│       └── dashboard.service.ts
├── infrastructure/
│   └── repositories/
│       └── prisma-dashboard.repository.ts
└── presentation/
    ├── controllers/
    │   └── dashboard.controller.ts
    ├── routes/
    │   └── dashboard.routes.ts
    └── schemas/
        └── dashboard.schemas.ts
```

> Remover os `.gitkeep` das pastas conforme os arquivos forem criados.

### Integração no app
- `backend/src/app/app.ts`: adicionar `dashboardRouter?: Router;` em `CreateAppOptions` e montar `if (options.dashboardRouter) app.use("/api/v1/dashboard", options.dashboardRouter);`.
- `backend/src/app/compositon-root.ts`: instanciar `PrismaDashboardRepository`, `DashboardService(dashboardRepository, budgetsService, logger)` e `createDashboardRouter(dashboardService, jwtProvider, refreshTokenRepository, userService)`.
- `backend/src/shared/application/logging/app-logger.ts`: opcionalmente adicionar `"dashboard.queried"` em `LogEvent` (o módulo `"dashboard"` já existe em `LOG_MODULES`). Nunca logar valores monetários nem payloads financeiros.

---

## 2. Contrato HTTP

### `GET /api/v1/dashboard`

- **Autenticação:** `createAuthenticationMiddleware` (cookie HttpOnly `AUTH_COOKIE_NAMES.access`). Sem middleware CSRF por ser operação `GET` somente leitura.
- **Query Params (`dashboardQuerySchema` com `.strict()`):**
  - `competence?: string` — formato `YYYY-MM` (`year` entre `2000` e `2100`, `month` entre `01` e `12`). Padrão: mês/ano atual em UTC.
  - `months?: string` — inteiro entre `3` e `12`. Padrão: `6`.
  - Qualquer parâmetro extra (ex.: `accountId`) é rejeitado com `400`.

### Respostas de erro
- `400 Bad Request` (`ErrorCode.VALIDATION_ERROR`): `"Parâmetros de consulta do dashboard inválidos."`
- `401 Unauthorized` (`ErrorCode.UNAUTHORIZED`): `"Autenticação inválida ou expirada."`

### Resposta de sucesso — `200 OK` (`sendSuccess(response, dto)`)

```typescript
export interface DashboardResponseDto {
  competence: string; // "YYYY-MM"
  previousCompetence: string; // "YYYY-MM"
  monthsWindow: number; // 3..12 (padrão 6)
  summary: {
    consolidatedBalance: number;
    activeAccountsCount: number;
    monthlyIncome: number;
    previousMonthlyIncome: number;
    incomeChangePercentage: number | null;
    monthlyExpense: number;
    previousMonthlyExpense: number;
    expenseChangePercentage: number | null;
    monthlyResult: number;
  };
  monthlyFlow: Array<{
    competence: string; // "YYYY-MM"
    year: number;
    month: number;
    income: number;
    expense: number;
    result: number;
  }>;
  accounts: Array<{
    id: string;
    name: string;
    type: AccountType;
    institution: string | null;
    color: string | null;
    currentBalance: number;
  }>;
  budgets: {
    year: number;
    month: number;
    summary: {
      totalBudgets: number;
      totalLimit: number;
      totalSpent: number;
      totalPending: number;
      totalRemaining: number;
      overallPercentage: number;
      onTrackCount: number;
      warningCount: number;
      exceededCount: number;
    };
    items: Array<{
      id: string;
      categoryId: string;
      categoryName: string;
      categoryColor: string | null;
      categoryIcon: string | null;
      limitAmount: number;
      spentAmount: number;
      pendingAmount: number;
      remainingAmount: number;
      usagePercentage: number;
      alertStatus: BudgetAlertStatus;
    }>;
  };
  pendingTransactions: {
    totalCount: number;
    overdueCount: number;
    totalPendingIncome: number;
    totalPendingExpense: number;
    items: Array<{
      id: string;
      description: string;
      amount: number;
      type: TransactionType;
      transactionDate: string; // "YYYY-MM-DD"
      dueState: DashboardPendingDueState; // "OVERDUE" | "TODAY" | "UPCOMING"
      accountId: string;
      accountName: string;
      categoryId: string | null;
      categoryName: string | null;
      categoryColor: string | null;
    }>;
  };
  recentTransactions: Array<{
    id: string;
    description: string;
    amount: number;
    type: TransactionType;
    status: TransactionStatus;
    transactionDate: string; // "YYYY-MM-DD"
    accountId: string;
    accountName: string;
    categoryId: string | null;
    categoryName: string | null;
    categoryColor: string | null;
  }>;
}
```

---

## 3. Regras de domínio e cálculos (`dashboard-metrics.calculator.ts`)

Manter funções puras e facilmente testáveis em `domain/services/dashboard-metrics.calculator.ts`:

1. **`resolveDashboardCompetence(competence?: string, now?: Date)`:**
   - Parseia `YYYY-MM` (validando `year` em `[2000, 2100]` e `month` em `[1, 12]`) ou usa `now.getUTCFullYear()` / `now.getUTCMonth() + 1`.
   - Retorna `{ year, month, competence: "YYYY-MM", previousYear, previousMonth, previousCompetence: "YYYY-MM" }`.
2. **`buildCompetenceWindow(endYear: number, endMonth: number, months: number)`:**
   - Gera a lista ordenada crescente de `months` competências terminando em `(endYear, endMonth)` (lidando corretamente com virada de ano, ex.: `2026-02` com `months=6` → `2025-09` até `2026-02`).
   - Retorna também `{ rangeStart: Date (UTC 00:00:00 do 1º dia do mês mais antigo), rangeEndExclusive: Date (UTC 00:00:00 do 1º dia do mês seguinte ao final) }`.
   - Observação: como `months >= 3`, o mês anterior (`previousCompetence`) está sempre contido dentro da própria janela de `monthlyFlow`! Isso permite reutilizar a **mesma agregação mensal** para `monthlyFlow`, `monthlyIncome`, `monthlyExpense`, `previousMonthlyIncome` e `previousMonthlyExpense` — reduzindo ainda mais o número de queries ao banco!
3. **`calculatePercentageChange(current: number, previous: number): number | null`:**
   - Se `previous <= 0` (ou `previous === 0`): retorna `null`.
   - Caso contrário: `roundTo1Decimal(((current - previous) / previous) * 100)`.
4. **`classifyPendingDueState(transactionDate: string, todayCivilDate: string): DashboardPendingDueState`:**
   - Comparação lexicográfica segura sobre strings `YYYY-MM-DD`:
     - `transactionDate < todayCivilDate` → `"OVERDUE"`
     - `transactionDate === todayCivilDate` → `"TODAY"`
     - `transactionDate > todayCivilDate` → `"UPCOMING"`
5. **Arredondamento monetário:**
   - Toda soma monetária no domínio usa conversão segura (`roundMoney(value) = Number(value.toFixed(2))`), evitando ruído binário (`0.1 + 0.2 = 0.30000000000000004`).

---

## 4. Consultas de infraestrutura (`PrismaDashboardRepository`)

Interface `IDashboardRepository`:
- `findActiveAccounts(userId: string): Promise<DashboardAccountRecord[]>`
  - `prisma.account.findMany({ where: { userId, status: AccountStatus.ACTIVE }, select: { id, name, type, institution, color, currentBalance }, orderBy: [{ currentBalance: "desc" }, { name: "asc" }] })`
- `aggregateConfirmedMonthlyTotals(userId: string, rangeStart: Date, rangeEndExclusive: Date): Promise<DashboardMonthlyTypeTotal[]>`
  - Agrega `Transaction` com `userId`, `deletedAt: null`, `status: CONFIRMED`, `transactionDate >= rangeStart` e `transactionDate < rangeEndExclusive`, agrupado por `(EXTRACT(YEAR FROM transaction_date), EXTRACT(MONTH FROM transaction_date), type)` usando `prisma.$queryRaw` parametrizado com `Prisma.sql` (sem concatenação de strings!) OU agrupamento seguro em SQL parametrizado retornando `{ year: number, month: number, type: TransactionType, total: number }`.
  - **Importante (Segurança):** usar **exclusivamente** template tagged `Prisma.sql` (nunca `$queryRawUnsafe`) e filtrar sempre por `user_id = ${userId}::uuid`, `deleted_at IS NULL`, `status = 'CONFIRMED'`.
- `getPendingSummaryAndItems(userId: string, todayCivilDate: Date, limit: number): Promise<DashboardPendingData>`
  - Executa em paralelo:
    1. `prisma.transaction.groupBy` por `type` (`where: { userId, deletedAt: null, status: PENDING }`, `_sum: { amount: true }`, `_count: { _all: true }`) → calcula `totalCount`, `totalPendingIncome`, `totalPendingExpense`;
    2. `prisma.transaction.count({ where: { userId, deletedAt: null, status: PENDING, transactionDate: { lt: todayCivilDate } } })` → `overdueCount`;
    3. `prisma.transaction.findMany({ where: { userId, deletedAt: null, status: PENDING }, orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }], take: limit, select: { ..., account: { select: { name: true } }, category: { select: { name: true, color: true } } } })`.
- `findRecentTransactions(userId: string, limit: number): Promise<DashboardTransactionItemRecord[]>`
  - `prisma.transaction.findMany({ where: { userId, deletedAt: null }, orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }], take: limit, select: { id, description, amount, type, status, transactionDate, accountId, categoryId, account: { select: { name: true } }, category: { select: { name: true, color: true } } } })`.

### Orquestração no `DashboardService`
No método `getDashboard(input: GetDashboardInputDto)`:
1. Resolve `competence`, `previousCompetence`, `monthsWindow` e `todayCivilDate` (`new Date().toISOString().slice(0, 10)`).
2. Dispara em paralelo com `Promise.all`:
   - `this.dashboardRepository.findActiveAccounts(userId)`
   - `this.dashboardRepository.aggregateConfirmedMonthlyTotals(userId, window.rangeStart, window.rangeEndExclusive)`
   - `this.dashboardRepository.getPendingSummaryAndItems(userId, todayDateUtc, DASHBOARD_PENDING_LIMIT)` (`6`)
   - `this.dashboardRepository.findRecentTransactions(userId, DASHBOARD_RECENT_LIMIT)` (`6`)
   - `this.budgetsService.listBudgets({ userId, year, month, page: 1, pageSize: DASHBOARD_BUDGETS_LIMIT, offset: 0, sortBy: BudgetSortBy.USAGE_PERCENTAGE, sortOrder: SortOrder.DESC })` (`5`)
3. Monta `monthlyFlow` para todos os meses da janela, extrai os totais da competência atual e da competência anterior, calcula `consolidatedBalance`, `monthlyResult` e variações `MoM`, e mapeia `DashboardResponseDto` via `DashboardMapper`.
4. Registra log `debug` com `module: "dashboard"`, `context: { userId, operation: "getDashboard" }` (sem valores monetários).

---

## 5. Plano de testes (Backend)

1. `backend/test/dashboard/dashboard-metrics.calculator.test.ts`:
   - Resolução de competência padrão (UTC) e explícita, virada de ano (`2026-01` → anterior `2025-12`);
   - Geração da janela de `months` (3, 6, 12) cruzando mudança de ano;
   - Cálculo de variação `MoM` (positivo, negativo, igual `0`, base anterior `0` → `null`);
   - Classificação `OVERDUE` / `TODAY` / `UPCOMING`.
2. `backend/test/dashboard/dashboard.service.test.ts`:
   - Orquestração completa com mocks de `IDashboardRepository` e `BudgetsService`;
   - Verificação de que `BudgetsService.listBudgets` é chamado com `year`, `month`, `pageSize: 5`, `sortBy: USAGE_PERCENTAGE`, `sortOrder: DESC`;
   - Consolidação correta de contas ativas, preenchimento com `0` de meses vazios em `monthlyFlow`, `monthlyResult` negativo/positivo, pendentes e recentes vazios e populados;
   - Isolamento por `userId` repassado a todos os colaboradores.
3. `backend/test/dashboard/dashboard.routes.test.ts`:
   - `401` sem cookie de autenticação;
   - `400` para `competence` inválida (`"2026-13"`, `"abc"`), `months` fora de `3..12` (`"2"`, `"13"`), e query param extra (`accountId=...`);
   - `200` com defaults e com `?competence=2026-11&months=6` retornando envelope `{ data }`.
