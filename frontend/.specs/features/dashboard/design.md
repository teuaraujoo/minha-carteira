# Design — Tela Home / Dashboard (`/`)

Alinhado ao [DESIGN.md](../../../../DESIGN.md) e aos padrões existentes de `AppShell`, `/accounts` e `/budgets`.

## 1. Estrutura de layout (`@container`)

Envolver o conteúdo principal da Home em um container `@container` para responder corretamente à abertura/fechamento da sidebar no `AppShell` (evitando compressão em `768px` tablet).

```text
+-------------------------------------------------------------------+
| Header Card (compacto):                                           |
| "Visão Geral" + subtexto | [ < Mês Ano > ] [Mês atual] [Olho]     |
+-------------------------------------------------------------------+
| KPI Grid (1 col -> @[640px]: 3 cols):                             |
| [ Saldo Consolidado ]  [ Receitas do Mês ]  [ Despesas do Mês ]   |
+-------------------------------------------------------------------+
| Analytics Row (1 col -> @[960px]: 12 cols):                       |
| [ Fluxo Mensal (6m) — 8 cols ]   | [ Saldo por Conta — 4 cols ]   |
+-------------------------------------------------------------------+
| Operations Row (1 col -> @[960px]: 12 cols):                      |
| [ Orçamentos do Mês — 6 cols ]   | [ Compromissos Pendentes — 6 ] |
+-------------------------------------------------------------------+
| Bottom Row (12 cols):                                             |
| [ Últimas Movimentações — lista limpa/tabela compacta ]           |
+-------------------------------------------------------------------+
```

> Alternativa equivalente aceita se melhorar equilíbrio visual: agrupar `Orçamentos`, `Compromissos Pendentes` e `Últimas Movimentações` em duas linhas de 2 colunas equilibradas, desde que os 6 blocos tenham hierarquia clara e zero compressão em tablet/mobile.

---

## 2. Tokens visuais e tipografia

- **Superfícies:** cards brancos (`bg-card` / `--surface`), borda sutil (`border-border` / `#E2E8F0`), `rounded-xl` (`12px`), sem sombras pesadas nem excesso de gradientes.
- **Valores monetários:** sempre `tabular-nums`, formatados em Real brasileiro (`formatDisplayCurrency` de `@/lib/formatters`), com máscara (`"•••••"`) quando o modo privacidade estiver ativo.
- **Cores semânticas:**
  - Receitas / saldo positivo / orçamento no limite → `--success` (`#16A34A`);
  - Despesas / estourado / atrasado → `--error` (`#DC2626`);
  - Atenção (`>= 80%`) / pendente hoje → `--warning` (`#F59E0B`);
  - Neutro / informativo / próximo → `--info` (`#0284C7`) ou `muted-foreground`.
- **Ícones:** exclusivamente `lucide-react` (`16px` / `20px`).

---

## 3. Detalhamento dos componentes

Organização sugerida em `frontend/components/dashboard/`:

- `dashboard-catalog.ts`: helpers de formatação de mês abreviado (`"Jul"`, `"Ago"`, ...), mapeamento de labels/estilos para `dueState` (`OVERDUE`, `TODAY`, `UPCOMING`), `AccountType`, `BudgetAlertStatus` e variação `%` (`formatPercentageChange`).
- `dashboard-kpi-cards.tsx`: os 3 cards de KPI (**Saldo consolidado**, **Receitas do mês**, **Despesas do mês**), reutilizando `AccountMetricCard` ou estrutura equivalente com `AnimatedMetricNumber`, badge de variação `MoM` e suporte a `hideValues`.
- `dashboard-monthly-flow-chart.tsx`: card com `ChartContainer` (`@/components/ui/chart`) + `BarChart` (`recharts`, barras agrupadas Receitas vs. Despesas com borda superior arredondada `radius={[6, 6, 0, 0]}`), eixo Y compacto, legenda limpa, tooltip com Receitas/Despesas/Resultado e empty state quando todos os 6 meses estiverem zerados.
- `dashboard-accounts-card.tsx`: lista de contas ativas clicáveis (`Link` para `/accounts/[accountId]`), bolinha/barra com a cor da conta, instituição/tipo, saldo `tabular-nums` e link `"Ver todas"` → `/accounts`.
- `dashboard-budgets-card.tsx`: barra de progresso global do mês, contadores resumidos (`No limite` / `Atenção` / `Estourado`), lista das top 5 categorias com barra de progresso individual e link `"Ver orçamentos"` → `/budgets`.
- `dashboard-pending-card.tsx`: resumo de valores a receber/a pagar + badge de atrasadas, lista dos até 6 compromissos com badge `Atrasada` / `Hoje` / `Próxima` e link `"Ver pendências"` → `/transactions`.
- `dashboard-recent-transactions-card.tsx`: lista responsiva das até 6 últimas movimentações com data, descrição, conta, categoria, badge de status (`Confirmada` / `Pendente`), valor colorido e link `"Ver todas"` → `/transactions`.
- `dashboard-skeleton.tsx`: esqueleto fiel ao layout dos 6 blocos durante o carregamento inicial (e feedback sutil de atualização ao trocar competência sem destruir o layout).

---

## 4. Estados e acessibilidade

- **Carregamento inicial:** exibir `DashboardSkeleton` com `aria-busy="true"`.
- **Troca de competência:** manter dados anteriores suavemente atenuados (`opacity-70`) ou skeleton discreto nos blocos dependentes da competência, evitando flash brusco.
- **Erro da API:** banner `role="alert"` em português com botão `"Tentar novamente"`.
- **Acessibilidade (WCAG 2.1 AA):**
  - Headings hierárquicos (`<h1>` no `AppShell`, `<h2>` na seção principal, `<h3>` nos cards);
  - `aria-label` nos botões de navegação mensal (`Mês anterior`, `Próximo mês`) e toggle de privacidade;
  - Contraste adequado nos badges e barras de progresso (`role="progressbar"`, `aria-valuenow`, `aria-valuemin={0}`, `aria-valuemax={100}`).
