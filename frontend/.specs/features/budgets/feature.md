# Tela de orçamentos por categoria (`/budgets`) e alerta de exclusão em `/categories`

> **Status da spec:** Aprovada pelo usuário para implementação na branch `feat/budgets`, alinhada à spec do backend (`backend/.specs/features/budgets/`).

## Objetivo

Construir a tela `/budgets` dentro do `AppShell` para gestão de orçamentos mensais por categoria (planejado × realizado com barra de progresso, indicador separado de despesas pendentes e cópia rápida do mês anterior), e atualizar a exclusão de categorias em `/categories` com um modal de confirmação que apresenta o alerta explícito dos efeitos colaterais e as contagens exatas de orçamentos e recorrências afetados.

---

## Rotas afetadas

| Rota | Finalidade | Acesso |
|---|---|---|
| `/budgets` | Gestão de orçamentos mensais por categoria, métricas, cópia do mês anterior, filtros, criação, edição e exclusão | Privado (`AppShell`) |
| `/categories` | Adição do modal de confirmação de exclusão exibindo impacto com contagens exatas (`linkedBudgetsCount`, `linkedActiveRecurringCount`, `linkedTransactionsCount`) | Privado (`AppShell`) |

---

## Escopo

### Incluído em `/budgets`

- **Cabeçalho consolidado (`Card size="sm"`):**
  - Navegador de competência mensal (`< Mês Ano >`, padrão mês/ano atual, com atalho discreto para voltar ao mês atual quando estiver em outro mês);
  - Badges de resumo (`N no limite`, `M em atenção`, `K estourados`);
  - Toggle de privacidade (`useHideValuesPreference` — ocultar/exibir valores monetários);
  - Botão secundário **`Copiar mês anterior`** (chama `POST /api/v1/budgets/copy-previous` com feedback claro em toast de quantos foram copiados e quantos foram ignorados);
  - Botão primário **`+ Novo orçamento`**.
- **Faixa de métricas (`AccountMetricCard` em `@container`):**
  - `Total planejado` (`totalLimit`, currency);
  - `Total gasto` (`totalSpent`, currency — apenas despesas `CONFIRMED`);
  - `Disponível` / `Excedido` (`totalRemaining`, currency, `tone="positive"` quando `>= 0` e `"negative"` quando `< 0`);
  - `Em alerta` (`warningCount + exceededCount`, integer, ou indicador de pendentes `totalPending` quando relevante).
- **Barra de filtros:**
  - Busca textual por nome da categoria ou observação (`debounce 300ms`, `maxLength=80`);
  - Filtro rápido de status (`Todos`, `No limite`, `Atenção ≥ 80%`, `Estourados`);
  - Ordenação (`Maior uso (%)`, `Maior limite`, `Maior gasto`, `Categoria (A–Z)`);
  - Contador de exibição e botão `Limpar filtros`.
- **Grade responsiva de cards (`BudgetsGrid` com `@container`):**
  - Layout exclusivamente em cards (`grid-cols-1 @[640px]:grid-cols-2 @[1060px]:grid-cols-3`), evitando sobreposição com a sidebar aberta;
  - Cada card exibe:
    - Ícone + cor + **nome da categoria** (e selo `Inativa` caso tenha sido desativada posteriormente em meses históricos);
    - **Badge de status**: `No limite` (verde `< 80%`), `Atenção` (âmbar `80%–99,9%`) ou `Estourado` (vermelho `>= 100%`);
    - **Barra de progresso** visual (limitada visualmente a `100%` de largura, exibindo o percentual real em `tabular-nums`, ex.: `118,5%`);
    - **Valores:** `Gasto` (`spentAmount`) de `Limite` (`limitAmount`) + `Restante` (`Restam R$ X`) ou `Excedido` (`Excedido em R$ X`);
    - **Despesas pendentes (quando `pendingAmount > 0`):** linha/badge discreta `+ R$ Y pendente neste mês`;
    - **Observação (`notes`)** opcional (`line-clamp-2`);
    - **Ações diretas:** `Editar` (abre modal permitindo editar apenas `limitAmount` e `notes`) e `Excluir` (abre modal de confirmação).
- **Modal de criação e edição (`BudgetFormDialog`):**
  - No modo criação: seleciona `Categoria` (apenas categorias `ACTIVE` que ainda não possuem orçamento naquela competência), `Limite mensal (R$)` com `NumericFormat` (`react-number-format`, sem ambiguidade BRL) e `Observação (opcional)` (máx. `300` caracteres); exibe a competência selecionada como contexto.
  - No modo edição: exibe a categoria e a competência em modo somente leitura (não editáveis) e permite alterar exclusivamente `Limite mensal (R$)` e `Observação (opcional)`.
  - Erros da API exibidos em banner `role="alert"` (`errors.root`), sem marcar incorretamente outro campo.

### Incluído em `/categories` (Alerta de exclusão com contagem)

- Ao clicar no botão de excluir uma categoria personalizada na tabela/cards de `/categories`:
  1. Abre um `Dialog` de confirmação (substituindo exclusão direta sem confirmação);
  2. Consulta `GET /api/v1/categories/:categoryId/deletion-impact` mostrando estado de carregamento rápido;
  3. Exibe o alerta contextual com as contagens reais:
     - Se `canDelete === false` (`linkedTransactionsCount > 0`): bloqueia o botão de excluir e informa exatamente quantas transações impedem a exclusão, orientando o usuário a **desativar** a categoria;
     - Se `canDelete === true`: exibe lista clara dos efeitos da exclusão:
       - `linkedBudgetsCount > 0`: *"X orçamento(s) vinculado(s) a esta categoria serão excluídos permanentemente."* (ou mensagem informativa caso `0`);
       - `linkedActiveRecurringCount > 0`: *"Y recorrência(s) ativa(s) vinculada(s) serão desativadas e ficarão sem categoria."*
     - Botões `Cancelar` e `Confirmar exclusão`.

---

## Critérios de aceite

- [x] `/budgets` navega entre meses, exibe métricas consolidadas, copia orçamentos ativos do mês anterior e renderiza os cards sem overflow em `320px`, `375px`, `768px` e `1280px+`.
- [x] Limiar visual de alerta segue estritamente `80%` (`WARNING`) e `100%` (`EXCEEDED`), com `pendingAmount` exibido separadamente de `spentAmount`.
- [x] Modal de edição permite alterar apenas `limitAmount` e `notes`, usando `NumericFormat` sem ambiguidade BRL.
- [x] Exclusão de categoria em `/categories` exibe modal com alerta de efeitos e contagens exatas de orçamentos e recorrências antes de executar `DELETE /api/v1/categories/:categoryId`.
- [x] `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam sem erros nem warnings.
