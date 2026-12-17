# Tela de transações recorrentes (`recurring-transactions`)

> **Status da spec:** Etapa 1 implementada e alinhada à spec do backend (`backend/.specs/features/recurring-transactions/`).

## Objetivo

Construir a tela `/recurring-transactions` dentro do `AppShell`, permitindo ao usuário cadastrar, listar exclusivamente em formato de cards em todas as larguras de tela, filtrar, editar em modal, ativar/desativar e excluir logicamente suas regras de receitas e despesas recorrentes de maneira simples e responsiva (do mobile `320px` ao desktop).

---

## Rota da feature

| Rota | Finalidade | Acesso |
| --- | --- | --- |
| `/recurring-transactions` | Listagem em cards, resumo, filtros, cadastro, edição em modal e controle de status das recorrências | Privado (`AppShell`) |

---

## Escopo

### Incluído nesta etapa

- Cabeçalho consolidado seguindo o padrão visual de `categories` e `transactions`:
  - Badges de resumo (`ativas` / `inativas`), filtro rápido de status (`Ativas`, `Inativas`, `Todas`), botão de ocultar/exibir valores (`useHideValuesPreference`) e botão principal **`+ Nova recorrência`**;
  - Faixa de métricas (`AccountMetricCard`: `Regras ativas` (`activeCount`), `Receitas ativas` (`totalActiveIncome`), `Despesas ativas` (`totalActiveExpense`) e `Inativas` (`inactiveCount`)).
- Barra de filtros:
  - Busca textual por `name` ou `description`;
  - Filtro por tipo (`Todos os tipos`, `Receitas`, `Despesas`), conta vinculada e ordenação (`Próxima ocorrência`, `Maior valor`, `Menor valor`, `Nome (A–Z)`);
  - Contador de exibição e botão `Limpar filtros`.
- **Listagem exclusivamente em formato de cards** (em todas as larguras de tela via `RecurringTransactionsGrid`, com grid responsivo `1` coluna no mobile, `2` no tablet/desktop médio e `3` em telas largas — sem tabela no desktop):
  - Cada card exibe obrigatoriamente:
    - **Nome (`name`)** (e descrição resumida opcional + conta vinculada);
    - **Status** (`Badge`: `Ativa` / `Inativa`);
    - **Categoria** (`Badge` com ícone e cor da categoria, ou `Sem categoria`);
    - **Próxima ocorrência** (`nextRunDate` formatada em `DD/MM/YYYY`, mais nota discreta `Encerra em DD/MM/YYYY` quando `endDate` estiver definida);
    - **Início** (`startDate` formatada em `DD/MM/YYYY`);
    - **Intervalo / Periodicidade** (exibição legível por preset, ex.: `Mensal`, `Quinzenal`, `Anual`, ou dinâmica `A cada 4 meses`);
    - **Valor** (`amount` formatado em BRL com sinal `+`/`-` conforme `type` e respeitando `hideValues`);
    - **Ações diretas no card:** botão **Editar** (abre o modal de edição), botão **Desativar / Reativar** (alterna status diretamente via API, igual à tela de categorias) e botão **Excluir** com modal de confirmação antes da exclusão lógica.
- **Modal de criação e edição (`RecurringTransactionFormDialog`):**
  - Mesmo padrão de abertura e fluxo da tela de categorias (`CategoryFormDialog` controlado por `open` + `recurringToEdit`);
  - Seletor de periodicidade baseado em **presets** (`Semanal`, `Quinzenal`, `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual` e `Personalizada...`).

### Backlog (Fora do escopo desta etapa)

- Exibição de histórico de transações já geradas automaticamente por cada regra;
- Ação manual de "Gerar ocorrência agora" ou execução automática via cron/fila (reservada para a Etapa 2 do backend);
- Gráficos analíticos de recorrências no dashboard.

---

## Decisões de UI aprovadas

1. **Listagem exclusivamente em cards para todos os viewports (decisão alinhada com o backend):**
   - Diferente de `categories` e `transactions` (que usam tabela no desktop e cards apenas no mobile), `/recurring-transactions` adota **exclusivamente cards** em mobile, tablet e desktop (`frontend/components/recurring-transactions/recurring-transactions-grid.tsx`), sem visão em tabela e sem componente `recurring-transactions-list.tsx`.
   - Justificativa: regras recorrentes concentram metadados de agenda (`Intervalo`, `Início`, `Próxima`, `Encerra em`), conta, categoria e ações diretas que têm melhor legibilidade e ergonomia em grade de cards do que em colunas horizontais largas.
2. **Modal único de cadastro/edição espelhando a tela de Categorias:**
   - O botão `+ Nova recorrência` abre o modal vazio;
   - O botão `Editar` em cada card abre o mesmo modal preenchido com os dados atuais da recorrência, atualizando a lista ao salvar (`onSaved`).
3. **Presets de periodicidade e modo personalizado inline:**
   - Presets definidos em `recurring-catalog.ts` (`WEEKLY/1`, `WEEKLY/2`, `MONTHLY/1`, `MONTHLY/2`, `MONTHLY/3`, `MONTHLY/6`, `YEARLY/1`).
   - Quando a regra carregada ou selecionada não corresponder a um preset, o seletor assume `"Personalizada..."` e exibe inline os campos `interval` + unidade (`dias`, `semanas`, `meses`, `anos`).
4. **Responsividade mobile nativa (`320px–640px`):**
   - Seguir todas as diretrizes levantadas em `docs/frontend/mobile-responsiveness-audit.md`: inputs com `text-base sm:text-[15px]` quando aplicável, botões com largura total no mobile (`w-full sm:w-auto`), área de toque adequada (`size="sm"` nos botões do card) e prevenção de overflow com `min-w-0` + `truncate`.

---

## Critérios de aceite

- [x] `/recurring-transactions` lista as regras exclusivamente em cards em todas as larguras de tela exibindo `status`, `categoria`, `próxima ocorrência`, `início`, `intervalo` (formatado), `valor` e botões de `Editar`, `Desativar` (ou `Reativar`) e `Excluir` (com confirmação).
- [x] Clicar em `Editar` abre o modal preenchido no mesmo padrão de `categories` e persiste alterações via `PATCH /api/v1/recurring-transactions/:recurringId`.
- [x] Clicar em `Desativar` / `Reativar` chama `/deactivate` ou `/reactivate`, exibe toast em português e atualiza contadores/listagem.
- [x] Modal de criação/edição suporta todos os presets definidos e a opção `"Personalizada..."`, sem quebrar em `320px`.
- [x] `yarn lint` e `yarn build` passam sem erros nem warnings.
