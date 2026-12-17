# Módulo de dashboard financeiro (`dashboard`)

> **Status da spec:** Aprovada pelo usuário para implementação na branch `feat/home-dashboard` (base `main` integrada com `feat/budgets`).

## Objetivo

Disponibilizar um endpoint BFF consolidado (`GET /api/v1/dashboard`) exclusivo para a tela inicial (Home), orquestrado pelo `DashboardService`, entregando em uma única chamada autenticada os 6 blocos principais do controle financeiro pessoal:

1. **Resumo do mês (Saldo, Receita e Despesa)** com comparativo mensal (`MoM`);
2. **Fluxo Mensal** dos últimos `N` meses (padrão `6`, encerrando na competência selecionada);
3. **Saldo por Conta** (contas ativas do usuário);
4. **Orçamentos do Mês** (reutilizando `BudgetsService` para a competência selecionada);
5. **Compromissos Pendentes** gerais (independentes da competência selecionada);
6. **Últimas Movimentações** gerais (independentes da competência selecionada).

---

## Escopo

### Incluído nesta entrega

- **Backend (`backend/src/modules/dashboard/`):**
  - Endpoint autenticado `GET /api/v1/dashboard` aceitando `competence` (`YYYY-MM`, opcional — padrão mês/ano atual em UTC) e `months` (`3..12`, opcional — padrão `6`);
  - **`DashboardService`** atuando como orquestrador BFF (sem criar camada `Facade` redundante), executando em paralelo (`Promise.all`):
    - Consultas analíticas/agregadas em **`IDashboardRepository`** (`PrismaDashboardRepository`) para saldos de contas ativas, receitas/despesas confirmadas (mês selecionado e mês anterior), série histórica de fluxo mensal, compromissos pendentes gerais e últimas movimentações gerais;
    - Reuso do contrato público **`BudgetsService.listBudgets`** para o resumo e top categorias de orçamentos da competência, garantindo consistência com os limiares (`80%` / `100%`) sem duplicar regra de negócio.
  - Registro da rota `/api/v1/dashboard` em `backend/src/app/app.ts` e injeção de dependências em `backend/src/app/compositon-root.ts`;
  - Testes unitários de domínio/regras puras, testes do `DashboardService` (orquestração, cálculos `MoM`, bordas e isolamento) e testes HTTP de rota (`401`, `400`, `200`, envelope `{ data }`).

### Fora do escopo

1. Filtro por conta (`accountId`) — a Home opera exclusivamente por competência mensal (`YYYY-MM`) sem filtro de conta.
2. Mutações a partir da Home (criação/confirmação/exclusão de transações, contas ou orçamentos continuam nos módulos dedicados).
3. Blocos de `recurring-transactions`, `goals` ou `groups` (backlog futuro após merge dessas entregas).
4. Gráficos de gastos por categoria independentes do bloco de Orçamentos.
5. Cache distribuído (Redis) ou alterações de schema Prisma adicionais além da base já integrada com `feat/budgets`.

---

## Decisões tomadas

1. **`DashboardService` como orquestrador BFF + `PrismaDashboardRepository` (Read Model):**
   - Evita múltiplas requisições fragmentadas do frontend e contorna o limite de paginação (`pageSize <= 100`) de `GET /api/v1/transactions` e o N+1 de `countLinkedTransactions` em `AccountsService.listAccounts`.
   - Mantém separação de responsabilidades: regras de cálculo de orçamento permanecem centralizadas em `BudgetsService`, enquanto agregações SQL/Prisma de leitura ficam em `PrismaDashboardRepository`.
2. **Competência apenas (`YYYY-MM`), sem filtro por conta:**
   - `competence` controla: `summary` (receitas/despesas do mês e comparativo vs. mês anterior), `monthlyFlow` (janela de `months` meses terminando em `competence`) e `budgets` (`year` + `month` da competência).
   - `accounts` sempre reflete o saldo consolidado atual das contas `ACTIVE`.
   - `pendingTransactions` e `recentTransactions` são **gerais** (não restritos à competência selecionada), para que compromissos vencidos/próximos e lançamentos recentes nunca fiquem ocultos ao navegar por meses anteriores.
3. **Regras de cálculo financeiro (`RN-019` e `RN-020`):**
   - Receitas, despesas e fluxo mensal consideram exclusivamente `status = CONFIRMED` e `deletedAt = null`.
   - Compromissos pendentes consideram exclusivamente `status = PENDING` e `deletedAt = null`, classificados contra a data civil atual (UTC `YYYY-MM-DD`) em `OVERDUE`, `TODAY` ou `UPCOMING`.
   - Variação percentual mensal (`incomeChangePercentage` / `expenseChangePercentage`): retorna `null` quando o valor do mês anterior for `0` (evita divisão por zero e distorção infinita); caso contrário `((atual - anterior) / anterior) * 100` arredondado para 1 casa decimal.
4. **Precisão monetária e contrato de tipos:**
   - Agregações realizadas sobre colunas `Decimal(14,2)` no PostgreSQL e serializadas como `number` com 2 casas decimais, preservando total compatibilidade com `AccountMapper`, `TransactionMapper` e `BudgetMapper`.

---

## Critérios de aceite

- [x] `GET /api/v1/dashboard` exige autenticação (`401` sem cookie válido) e isola estritamente todos os dados por `request.auth.userId`.
- [x] Query params validados via Zod `.strict()`, retornando `400` para `competence` inválida, `months` fora de `3..12` ou parâmetros desconhecidos (incluindo `accountId`).
- [x] `summary` calcula corretamente `consolidatedBalance` (somente contas `ACTIVE`), `activeAccountsCount`, `monthlyIncome`, `monthlyExpense`, `monthlyResult`, valores do mês anterior e variações percentuais `MoM` (tratando base `0` como `null`).
- [x] `monthlyFlow` retorna exatamente `months` entradas contíguas em ordem cronológica crescente terminando em `competence`, preenchendo com `0` os meses sem movimentações confirmadas.
- [x] `accounts` lista contas `ACTIVE` ordenadas por maior `currentBalance` (desempate por `name ASC`), sem N+1.
- [x] `budgets` delega a `BudgetsService.listBudgets` para `(year, month)` da competência, retornando o resumo consolidado e até `5` itens ordenados por `USAGE_PERCENTAGE DESC`.
- [x] `pendingTransactions` retorna os totalizadores globais (`totalCount`, `overdueCount`, `totalPendingIncome`, `totalPendingExpense`) e os até `6` compromissos `PENDING` mais urgentes (`transactionDate ASC, createdAt ASC`) com `dueState` (`OVERDUE` | `TODAY` | `UPCOMING`).
- [x] `recentTransactions` retorna as até `6` movimentações mais recentes (`deletedAt = null`, `transactionDate DESC, createdAt DESC`) com snapshot de conta e categoria.
- [x] Testes unitários, de serviço e de rotas passando (`yarn test`) e `tsc --noEmit` sem novos erros.
