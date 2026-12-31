# Feature Frontend — Transferências Internas, Recorrências Internas e Aportes Híbridos em Metas (`internal-transfers-and-hybrid-goals`)

> **Status da spec:** Aprovada para implementação bloco a bloco.
> **Branch:** `feat/internal-transfers-and-hybrid-goals`
> **Worktree:** `C:\Users\teco0\Documents\GitHub\minha-carteira-internal-transfers-goals`

## 1. Objetivo

Entregar uma experiência fluida, responsiva (`360px` a `1440px+`) e coerente com o design do **Minha Carteira** (modo claro e escuro) para:
1. Lançar, filtrar, visualizar, confirmar e excluir **Transferências internas** entre contas cadastradas (em `/transactions` e nos cards de movimentações da Home);
2. Cadastrar, editar, filtrar e processar **Transferências internas recorrentes** em `/recurring-transactions`;
3. Registrar **Aportes híbridos em metas** (`/goals/[goalId]`) escolhendo entre **Apenas registrar (sem transação)**, **Transferir entre contas** ou **Lançar despesa**, além de **estornar** aportes registrados sem transação diretamente no histórico da meta.

---

## 2. Experiência do Usuário

### 2.1. Transações Internas (`/transactions` e Home Dashboard)
- **Botão rápido e seletor de tipo no modal:**
  - Na tela `/transactions`, incluir atalho **"Transferência"** ao lado de Receita/Despesa (ou seletor de 3 abas no modal: **Receita**, **Despesa**, **Transferência** com ícone `ArrowLeftRight` e cor teal/ciano da marca `#015363` / `#00C7C4`);
  - Quando **Transferência** estiver selecionada:
    - Exibir **Conta de origem** e **Conta de destino** com botão rápido de inverter contas (`ArrowLeftRight`) e validação clara impedindo escolher a mesma conta;
    - Pré-selecionar automaticamente a categoria ativa **`Transferências`** (quando disponível), mantendo a opção de trocar ou escolher "Sem categoria";
    - Exibir breve nota explicativa: *"Move o saldo entre suas contas sem alterar receitas, despesas do mês ou orçamentos."*
- **Listagem, filtros e detalhes (`/transactions` e Home):**
  - Filtro de tipo inclui **"Transferências"**;
  - Na tabela desktop, cards mobile, modal de detalhe (`TransactionDetailDialog`) e cards de **Últimas movimentações / Compromissos pendentes** na Home:
    - Exibir ícone `ArrowLeftRight` em destaque teal/ciano neutro (sem sinal enganoso de gasto/receita na visão geral), mostrando a rota **`Conta origem → Conta destino`**;
    - No botão de confirmação de pendência (`TransactionDetailDialog` e linha/card), exibir `"Confirmar transferência"` quando `type === "TRANSFER"`.

### 2.2. Transferências Internas em Recorrências (`/recurring-transactions`)
- No modal de criação/edição (`RecurringTransactionFormDialog`), evoluir o seletor de tipo para 3 opções: **Receita**, **Despesa** e **Transferência**.
- Quando **Transferência** estiver ativa:
  - Exibir **Conta de origem** e **Conta de destino** (com validação de contas distintas);
  - Pré-selecionar a categoria ativa **`Transferências`** na criação.
- Na listagem, filtros por tipo e cards/tabela de `/recurring-transactions`, exibir `TRANSFER` com badge/ícone `ArrowLeftRight` e indicação `Origem → Destino`, mantendo funcionando `"Processar agora"`, edição, desativação/reativação e exclusão.

### 2.3. Aportes Híbridos em Metas (`/goals/[goalId]`)
- **Modal `GoalContributionDialog`:**
  - Seletor visual de 3 modos de aporte:
    1. **Apenas registrar** *(sem transação)* — ideal para contas de investimento/cofrinhos onde o dinheiro já está guardado. Permite escolher opcionalmente uma conta apenas como referência (ou `"Nenhuma conta"`) com aviso claro de que o saldo da conta **não** será alterado;
    2. **Transferir entre contas** — exibe **Conta de origem** e **Conta de destino** (destacando contas de investimento/poupança), move o saldo sem contar como despesa mensal e soma na meta;
    3. **Lançar despesa** — exige **Conta de origem**, debita a conta e gera uma despesa confirmada (comportamento clássico).
  - *Sugestão inteligente:* se o usuário possuir contas do tipo `INVESTMENT` ativas e abrir o modal, oferecer descrição clara para facilitar escolher entre "Apenas registrar" (dinheiro já investido) e "Transferir entre contas" (enviando da conta corrente para investimentos).
- **Histórico de contribuições (`/goals/[goalId]`):**
  - Cada item exibe o modo com badge discreto (`Somente registro`, `Transferência`, `Despesa` ou `Estorno`) e o contexto de conta (`Origem → Destino`, nome da conta de referência ou `Sem conta vinculada`);
  - Para contribuições `RECORD_ONLY` ainda não estornadas (enquanto a meta não estiver `CONVERTED`), exibir ação **"Estornar"** que abre confirmação com botão com `loading` e chama `POST /api/v1/goals/:goalId/contributions/:contributionId/reverse`, atualizando progresso, saldo acumulado e gráfico imediatamente.

---

## 3. Critérios de Aceite

- [ ] Modal de Transações e tela `/transactions` suportam criar, filtrar, detalhar, confirmar e excluir `TRANSFER`, com invalidação correta de queries de contas, transações e dashboard.
- [ ] Home Dashboard renderiza transferências recentes e pendentes exibindo `Origem → Destino` sem quebrar tipagem ou layout.
- [ ] Modal e listagem de `/recurring-transactions` suportam criar, editar, filtrar e processar (`processNow`) recorrências do tipo `TRANSFER`.
- [ ] Modal de aportes em `/goals/[goalId]` suporta os 3 modos (`RECORD_ONLY`, `TRANSFER`, `EXPENSE`) com `CurrencyInput` (máscara PIX) e `Button` com `loading`, e o histórico permite estornar aportes `RECORD_ONLY` diretamente.
- [ ] Todos os formulários preservam prevenção de auto-zoom mobile (`16px`), estados de carregamento padronizados em botões e responsividade limpa em `360px+` (light e dark).
- [ ] `yarn next typegen`, `yarn tsc --noEmit`, `yarn lint` (0 erros e 0 warnings) e `yarn build` passando.
