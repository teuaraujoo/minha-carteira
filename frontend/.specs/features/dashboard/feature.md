# Tela Home — Visão Geral / Dashboard (`/`)

> **Status da spec:** Aprovada pelo usuário para implementação na branch `feat/home-dashboard`, alinhada à spec do backend (`backend/.specs/features/dashboard/`).

## Objetivo

Substituir o placeholder atual em `frontend/app/page.tsx` pelo **Dashboard Financeiro (Visão Geral)** dentro do `AppShell`, consumindo exclusivamente o endpoint BFF `GET /api/v1/dashboard` e apresentando de forma clara, responsiva e orientada a leitura os 6 blocos acordados, com navegação direta para as telas dedicadas de cada módulo.

---

## Rotas afetadas

| Rota | Finalidade | Acesso |
|---|---|---|
| `/` | Visão Geral financeira mensal com KPIs, fluxo mensal, contas, orçamentos, compromissos pendentes e últimas movimentações | Privado (`AppShell`) |

---

## Escopo

### Incluído em `/`

1. **Cabeçalho da Visão Geral:**
   - Título/subtítulo contextual e navegador mensal (`< Mês Ano >`, reutilizando `formatCompetenceLabel` / `shiftCompetence` de `@/components/budgets/budget-catalog` ou utilitário compartilhado), com botão discreto `"Mês atual"` quando fora da competência corrente;
   - **Sem filtro de conta** (apenas competência `YYYY-MM`);
   - Toggle de privacidade (ocultar/exibir valores monetários com `Eye` / `EyeOff`, seguindo o padrão já usado em `/budgets` e `/accounts`).
2. **Cards de Saldo, Receita e Despesa (3 KPIs principais):**
   - **Saldo consolidado:** `summary.consolidatedBalance` + subtexto com quantidade de contas ativas (`N contas ativas`);
   - **Receitas do mês:** `summary.monthlyIncome` + badge de variação `%` vs. mês anterior (`incomeChangePercentage`, exibindo `"Sem base anterior"` quando `null`);
   - **Despesas do mês:** `summary.monthlyExpense` + badge de variação `%` vs. mês anterior (`expenseChangePercentage`, destacando redução como positivo e aumento como alerta).
3. **Fluxo Mensal (Últimos 6 meses):**
   - Gráfico interativo com `recharts` + `@/components/ui/chart` comparando **Receitas** (`--success` / `#16A34A`) e **Despesas** (`--error` / `#DC2626`) nos últimos 6 meses terminando na competência selecionada;
   - Tooltip customizado exibindo Receitas, Despesas e **Resultado líquido** (`result`) formatados em BRL (`tabular-nums`, respeitando modo privacidade);
   - Resumo discreto do resultado líquido da competência selecionada no cabeçalho do card.
4. **Saldo por Conta:**
   - Lista compacta das contas `ACTIVE` com indicador de cor, nome, instituição/tipo e `currentBalance` formatado em BRL (`tabular-nums`);
   - Cada item navega para `/accounts/[accountId]` e o cabeçalho oferece link `"Ver todas"` → `/accounts`;
   - Empty state com link `"Cadastrar conta"` → `/accounts`.
5. **Orçamentos do Mês:**
   - Resumo consolidado da competência (`totalSpent` de `totalLimit`, `%` geral com barra de progresso e badges compactos de `warningCount` / `exceededCount`);
   - Lista das top 5 categorias ordenadas por maior uso (`usagePercentage`), com cor da categoria, barra de progresso (limitada visualmente a `100%` com rótulo do percentual real), status (`No limite`, `Atenção`, `Estourado`) e valores gasto/limite;
   - Link `"Gerenciar orçamentos"` → `/budgets` e empty state com CTA para `/budgets`.
6. **Compromissos Pendentes (Gerais):**
   - Totalizadores no cabeçalho (`totalPendingIncome` a receber, `totalPendingExpense` a pagar e selo de `overdueCount` atrasadas quando `> 0`);
   - Lista dos até 6 compromissos `PENDING` mais próximos/atrasados com descrição, conta, categoria, data formatada (`dd/MM/yyyy`), valor e badge de urgência (**Atrasada**, **Hoje**, **Próxima**);
   - Link `"Ver pendências"` → `/transactions` e empty state positivo (`"Nenhum compromisso pendente"`).
7. **Últimas Movimentações (Gerais):**
   - Lista das até 6 transações mais recentes com descrição, conta, categoria (ou `"Sem categoria"`), data, badge de status (`Confirmada` / `Pendente`) e valor colorido (`+` verde para `INCOME`, `-` vermelho para `EXPENSE`);
   - Link `"Ver todas"` → `/transactions` e empty state com link para `/transactions`.

### Fora do escopo
- Ações de escrita direta na Home (criar transação, confirmar pendência, editar orçamento) — apenas leitura e links de navegação;
- Filtro por conta financeira na Home;
- Instalação de novas bibliotecas externas.

---

## Critérios de aceite

- [x] `frontend/services/dashboard.service.ts` consome `GET /api/v1/dashboard?competence=YYYY-MM&months=6` usando `apiClient`.
- [x] Todos os 6 blocos renderizam corretamente com dados reais, skeletons durante carregamento, empty states coerentes e estado de erro com botão `"Tentar novamente"`.
- [x] Navegar entre meses atualiza `summary`, `monthlyFlow` e `budgets`, mantendo `accounts`, `pendingTransactions` e `recentTransactions` consistentes com a regra de visão geral.
- [x] Modo privacidade oculta todos os valores monetários (incluindo tooltips/eixos do gráfico).
- [ ] Responsivo sem overflow horizontal em `320px`, `375px`, `768px` (com sidebar aberta/fechada usando `@container` quando necessário) e `1280px+`.
- [x] `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam sem erros.
