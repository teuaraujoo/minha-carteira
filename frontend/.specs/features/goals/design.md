# Design — Metas Individuais (`/goals`)

## Alinhamento com o Design System (`DESIGN.md`)

- **Cores:** `primary` (`#012048`), `secondary` (`#015363`), `accent` (`#00C7C4`), `background` (`#F8FAFC`), `surface` (`#FFFFFF`), `border` (`#E2E8F0`), `text` (`#0F172A`), `text-muted` (`#64748B`), além dos tokens de estado (`success` `#16A34A`, `warning` `#F59E0B`, `error` `#DC2626`).
- **Tipografia:** `Space Grotesk` + `Poppins`, valores monetários com `tabular-nums`.
- **Componentes reutilizados (`frontend/components/ui/`):**
  - `card`, `button`, `badge`, `tabs`, `dialog`, `input`, `label`, `select`, `empty`, `chart`.

---

## 1. Página `/goals` (`app/goals/page.tsx`)

### Estrutura visual
- **Cabeçalho:** Título `"Metas"`, subtítulo explicando o acompanhamento de objetivos financeiros individuais e botão primário `"Nova meta"` (abre `GoalFormDialog`).
- **Filtros por status (`Tabs`):** `Todas`, `Ativas` (`ACTIVE`), `Pausadas` (`PAUSED`), `Concluídas` (`COMPLETED`).
- **Grid de Metas (`GoalCard`):**
  - Faixa/destaque com `color` e `icon` configurados na meta;
  - Nome da meta, descrição resumida e badge de status (`Ativa`, `Pausada`, `Concluída`);
  - Valor acumulado (`currentAmount`) e, quando houver `targetAmount`, barra de progresso (`progressPercentage%`), valor-alvo e valor restante (`remainingAmount`);
  - Data-alvo (`targetDate`, quando definida);
  - Clique no card navega para `/goals/[goalId]`.
- **Estado vazio:** usar `Empty` quando não houver metas cadastradas para o filtro selecionado.

---

## 2. Página de Detalhe `/goals/[goalId]` (`app/goals/[goalId]/page.tsx`)

### Estrutura visual
- **Cabeçalho:**
  - Link `"Voltar para Metas"`, ícone/cor da meta, nome, badge de status, descrição e `updatedAt`;
  - **Botões de ação conforme o estado (`GoalStatus`):**
    - `ACTIVE`: `"Contribuir"` (destaque), `"Pausar"`, `"Concluir"`, `"Editar"`, `"Excluir"`.
    - `PAUSED`: `"Retomar"` (volta para `ACTIVE`), `"Concluir"`, `"Editar"`, `"Excluir"`.
    - `COMPLETED`: `"Reabrir"` (abre `GoalFormDialog` em modo de reabertura caso `currentAmount >= targetAmount`, exigindo `targetAmount > currentAmount`), `"Editar"` (dados descritivos/visuais), `"Excluir"`.
- **Cards de Métricas:**
  - **Acumulado** (`currentAmount`)
  - **Objetivo** (`targetAmount` ou `"Sem valor-alvo"`)
  - **Restante** (`remainingAmount` ou `"—"`)
  - **Progresso** (`progressPercentage%` ou `"—"`)
- **Gráfico de Evolução (`GoalContributionsChart`):**
  - Gráfico de evolução acumulada das contribuições ao longo do tempo usando `components/ui/chart.tsx` + `recharts`.
- **Histórico de Contribuições:**
  - Lista cronológica com descrição, conta de origem (`accountName`), data (`contributedAt`) e valor (`+R$ ...` em `tabular-nums`).

---

## 3. Modais (`Dialog`)

- **`GoalFormDialog`:**
  - Criação e edição de `name`, `description`, `targetAmount` (opcional), `targetDate` (opcional), `color` e `icon`.
  - Validação client-side antes do envio: se a meta já foi batida e estiver sendo reaberta, exigir `targetAmount > currentAmount` com mensagem clara em PT-BR; se ainda não foi batida e informar `targetAmount <= currentAmount`, exibir aviso informativo de que a meta será concluída automaticamente.
- **`GoalContributionDialog`:**
  - Campo de valor (`> 0`), seleção de **Conta financeira ativa** (carregada via `accountsService.listAccounts`), descrição opcional e data; informa que o valor será debitado da conta selecionada e gerará uma transação de despesa confirmada.
- **`GoalDeleteDialog`:**
  - Dialog de confirmação obrigatório antes de chamar `DELETE /api/v1/goals/:goalId`.
  - Informa explicitamente ao usuário que **ao excluir a meta, todo o histórico de contribuições vinculado a ela será perdido permanentemente** (enquanto os lançamentos já registrados nas contas financeiras são mantidos).
