# Feature: Correções de Responsividade Mobile/Tablet e Menu Híbrido de Ações

## 1. Contexto e Motivação

Após a conclusão das entregas recentes da plataforma **Minha Carteira** (Metas, Grupos, Orçamentos, Contas, Transações, Amigos, Configurações e Notificações In-App), foi realizada uma auditoria automatizada de QA de interface e responsividade com Playwright + Axe nos viewports `360×800` (mobile pequeno), `390×844` (mobile padrão), `768×1024` (tablet retrato) e `1440×900` (desktop), complementada por inspeção visual dos screenshots e revisão das telas de detalhe.

A auditoria identificou falhas concretas de overflow horizontal, corte de overlays, colisão de filtros em tablet, corte de botões em modais móveis, tabelas truncadas e excesso de botões simultâneos nos cabeçalhos das telas de detalhe no celular.

---

## 2. Problemas Encontrados na Auditoria

### 2.1. Dropdown do Sino de Notificações cortado à esquerda (Crítico — Mobile `360px` / `390px`)
- **O que foi encontrado:** Ao abrir a central de notificações pelo sino no cabeçalho em `360×800`, o painel (`absolute right-0 w-[min(23rem,calc(100vw-1.5rem))]`) extrapola **42px para fora da borda esquerda** da viewport porque o ícone do sino está deslocado à esquerda do avatar do usuário. O título aparece cortado como *"ficações"* e o conteúdo à esquerda fica inacessível.

### 2.2. Overflow horizontal na barra de abas de Metas (Crítico — Mobile `360px` / `390px`)
- **O que foi encontrado:** Em `/goals`, a barra de 5 abas (`Todas`, `Ativas`, `Pausadas`, `Concluídas`, `Convertidas`) ocupa `448px` fixos sem rolagem interna ou contenção de largura, provocando **overflow horizontal de +104px em `360px` e +74px em `390px`**, encurtando a barra superior e gerando scroll horizontal global.

### 2.3. Overflow horizontal e sobreposição de botão na tela de Contas (Crítico — Mobile `360px` / `390px`)
- **O que foi encontrado:** Em `/accounts`, o grid principal da visão em pilha não definia `grid-cols-1` nem `min-w-0` nos filhos, expandindo o container para `391px` intrínsecos e gerando **overflow horizontal de +47px em `360px` e +17px em `390px`**. Além disso, o botão flutuante `+ Nova conta` sobreposto ao canto inferior direito do cartão em destaque gerava colisão interativa e duplicava a ação `+ Nova conta` já presente no topo da tela.

### 2.4. Colisão da barra de filtros em Orçamentos (Crítico — Tablet `768px` e Mobile `360px`)
- **O que foi encontrado:** Em `/budgets`, o grid de filtros usava `md:grid-cols-3` a partir de `768px` (onde a barra lateral consome `240px`), deixando espaço insuficiente para as 4 opções segmentadas (`Todos`, `No limite`, `Atenção`, `Estourados`) que colidiam e se sobrepunham ao seletor de ordenação (`Maior consumo (%)`). Em `360px`, o quarto botão (`Estourados`) ficava comprimido contra a borda direita e todos os botões tinham altura reduzida (`28px`).

### 2.5. Corte dos botões inferiores no modal de Nova Meta (Alto — Mobile `360×800`)
- **O que foi encontrado:** Ao abrir o modal *Nova meta individual* em `360×800`, a soma dos campos com o seletor de cores e a grade de ícones fazia o botão `Cancelar` ficar parcialmente cortado na borda inferior da tela (risco ainda maior em celulares de `667px`/`740px` de altura), além de swatches de cor com `28×28px`.

### 2.6. Tabela de Transações cortada no Tablet e controles interativos aninhados (Alto — Tablet `768px` e Mobile `390px`)
- **O que foi encontrado:** Em `/transactions`, a alternância entre cartões móveis e tabela desktop ocorria em `sm:` (`640px`), exibindo uma tabela de `min-w-[780px]` em um espaço útil de ~`480px` no tablet `768px`, cortando a coluna `STATUS` e ocultando `DATA`, `VALOR` e `AÇÕES`. Além disso, o Axe reportou 3 violações sérias de `nested-interactive` e 1 de `list` nos cartões móveis (`<li role="button">` contendo `<button>`).

### 2.7. Quebra irregular de abas, aperto no cartão e overflow residual em Amigos (Alto — Mobile `360px`)
- **O que foi encontrado:** Em `/friends`, o cartão de amigo mantinha perfil e ações na mesma linha rígida sem empilhamento no mobile, espremendo os dados do usuário e provocando overflow horizontal residual de **+2px** em `360px`. A barra de 5 abas quebrava em 3 linhas irregulares dentro de um único bloco arredondado.

### 2.8. Poluição visual nos cabeçalhos de Detalhe de Meta, Grupo e Conta (UX Mobile)
- **O que foi encontrado:** No detalhe de uma meta individual (`/goals/[goalId]`), até **6 botões** (`Contribuir`, `Pausar`, `Concluir`, `Transformar em grupo`, `Editar`, `Excluir`) eram renderizados simultaneamente, quebrando em múltiplas linhas no celular e expondo ações destrutivas ao toque acidental. Situação análoga ocorria em `/groups/[groupId]` (botão `Sair` exposto) e `/accounts/[accountId]` (5 botões em 2 linhas no mobile).

---

## 3. O Que Será Feito

1. **Dropdown do Sino (`NotificationsBell`):** Usar posicionamento fixo ancorado às margens da viewport no mobile (`fixed inset-x-3 top-16`) e popover alinhado à direita a partir de `sm:` (`sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[23rem]`).
2. **Abas responsivas (`TabsList` + `/goals` + `/friends`):** Permitir contenção de largura (`max-w-full overflow-x-auto`) com rolagem horizontal suave sem barra intrusiva no componente base `TabsList`, aplicando faixa única rolável em `/goals` e `/friends` sem overflow global.
3. **Tela de Contas (`/accounts`):** Definir `grid-cols-1` e `min-w-0` nas colunas da tela de contas (modos Pilha e Grade) e remover o botão flutuante duplicado (`showAddNotch`) sobreposto ao cartão na pilha, eliminando o overflow horizontal e a sobreposição.
4. **Filtros de Orçamentos (`/budgets`):** Ajustar o grid de filtros para `grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_minmax(190px,220px)]` (com o grupo de status ocupando `md:col-span-2 xl:col-span-1`), além de grade `grid-cols-2` no mobile `< sm` para as 4 opções de status com altura confortável de toque (`min-h-9`).
5. **Modais extensos em telas móveis (`GoalFormDialog`, `GroupFormDialog`, `IconPicker`):** Compactar a altura máxima da grade de ícones no mobile (`max-h-32 sm:max-h-48`), fixar o rodapé de ações no fundo visível do modal (`sticky bottom-0`) com fundo sólido e divisor no mobile, e ampliar os swatches de cor para `size-8` (`32×32px`).
6. **Transações (`/transactions`):** Alterar a transição de cartões para tabela desktop de `sm:` para `xl:` (`1280px`), exibindo grade de 2 colunas de cartões no tablet (`sm:grid sm:grid-cols-2`), e reestruturar os cartões móveis para separar a área clicável de detalhe dos botões de ação (resolvendo `nested-interactive` e `list`).
7. **Tela de Amigos (`/friends`):** Empilhar cabeçalho do cartão e botões de ação no mobile (`flex-col sm:flex-row`) em `FriendsList` (e garantir `min-w-0` consistente em `FriendRequestsList`) e converter a barra de abas para faixa horizontal rolável limpa no mobile.
8. **Menu Híbrido de Ações (`ActionMenu` + `⋮`) nas telas de detalhe:**
   - Criar componente reutilizável acessível `ActionMenu` (gatilho `⋮`, fechamento por `Escape` e clique fora, suporte a itens desabilitados, divisor e variante destrutiva).
   - **Detalhe da Meta (`/goals/[goalId]`):** Expor na barra principal `Contribuir` (ou `Retomar` / `Reabrir` conforme status) + `Editar` + `Concluir` (apenas em `sm:`+) + menu **`⋮`** contendo `Concluir` (no mobile), `Pausar`, `Transformar em grupo` e, após divisor, `Excluir` (em vermelho).
   - **Detalhe do Grupo (`/groups/[groupId]`):** Expor na barra principal `Contribuir` + `Convidar amigo` (quando ativo) + menu **`⋮`** contendo `Editar grupo` (para dono) ou `Sair do grupo` em vermelho (para membros).
   - **Detalhe da Conta (`/accounts/[accountId]`):** Expor `Nova movimentação` + `Editar` + alternância de visibilidade de saldo + menu **`⋮`** contendo `Desativar`/`Reativar` e, após divisor, `Excluir` (em vermelho, respeitando a regra de integridade).

---

## 4. Critérios de Aceitação

- **Zero overflow horizontal (`scrollWidth <= innerWidth`)** em `360×800`, `390×844`, `768×1024` e `1440×900` nas telas `/`, `/transactions`, `/accounts`, `/accounts/[id]`, `/categories`, `/recurring-transactions`, `/budgets`, `/goals`, `/goals/[id]`, `/groups`, `/groups/[id]`, `/friends` e `/settings`.
- Dropdown do sino de notificações totalmente contido na viewport em `360×800` (`left >= 8px` e `right <= 352px`).
- Zero colisões/sobreposições na barra de filtros de `/budgets` em `768×1024` e nos cartões de `/accounts` em todos os viewports.
- Botões de ação visíveis sem corte ao abrir o modal *Nova meta individual* em `360×800`.
- `/transactions` exibe cartões sem corte em `768×1024` e zero violações Axe de `nested-interactive` ou `list`.
- Barra de ações em `/goals/[goalId]`, `/groups/[groupId]` e `/accounts/[accountId]` organizada em linha limpa no mobile com ações secundárias e destrutivas protegidas no menu `⋮`.
- `yarn lint`, `yarn tsc --noEmit` e `yarn build` passando sem erros.
