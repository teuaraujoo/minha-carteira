# Design — Tela de orçamentos por categoria (`/budgets`)

## 1. Estrutura da Página (`frontend/app/budgets/page.tsx`)

Seguindo o mesmo padrão visual de `frontend/app/categories/page.tsx` e `frontend/app/recurring-transactions/page.tsx`, respeitando os tokens de `DESIGN.md`:

1. **Card de Cabeçalho e Resumo (`Card size="sm"`):**
   - **Topo esquerdo:** etiqueta `"PLANEJAMENTO MENSAL"`, badges de saúde (`N no limite`, `M em atenção`, `K estourados`), título `Orçamentos` + botão de ocultar/exibir valores (`Eye` / `EyeOff`).
   - **Topo direito:**
     - **Seletor de competência mensal:** botão `<` (`ChevronLeft`), rótulo `Dezembro 2026` (capitalizado em `pt-BR`), botão `>` (`ChevronRight`) e botão discreto `Mês atual` quando fora da competência corrente;
     - Botão `variant="outline"` **`Copiar mês anterior`** (ícone `Copy`);
     - Botão primário **`+ Novo orçamento`** (ícone `Plus`).
   - **Faixa de métricas (`@container` com `grid-cols-1 @[360px]:grid-cols-2 @[760px]:grid-cols-4`):**
     - `Total planejado` (`totalLimit`, `currency`);
     - `Total gasto` (`totalSpent`, `currency`, `tone="negative"` se `totalSpent > totalLimit`, senão `neutral`);
     - `Disponível` (`totalRemaining`, `currency`, `tone={totalRemaining >= 0 ? "positive" : "negative"}`, rótulo `"Excedido"` se `< 0`);
     - `Em alerta / Estourados` (`warningCount + exceededCount`, `integer`, `tone={exceededCount > 0 ? "negative" : warningCount > 0 ? "warning" : "neutral"}`).
   - Se `totalPending > 0`, exibir linha informativa sutil abaixo das métricas: *"Despesas pendentes em categorias orçadas neste mês: R$ X,XX (não somadas ao total gasto)."*

2. **Barra de Busca e Filtros (`Card size="sm"`):**
   - Busca textual (`maxLength={80}`, debounce `300ms`) por nome da categoria ou observação;
   - Grupo/Select de filtro por status (`Todos`, `No limite`, `Atenção (≥ 80%)`, `Estourados`);
   - Select de ordenação (`Maior consumo (%)`, `Maior limite`, `Maior gasto`, `Categoria (A–Z)`);
   - Contador `"Exibindo X de Y orçamentos"` + botão `"Limpar filtros"`.

3. **Grade de Cards (`BudgetsGrid` em `frontend/components/budgets/budgets-grid.tsx`):**
   - Container query `@container`: `grid-cols-1 gap-4 @[640px]:grid-cols-2 @[1060px]:grid-cols-3`.
   - Estado vazio sem filtros oferece dois CTAs lado a lado: **`Copiar mês anterior`** (outline) e **`+ Novo orçamento`** (primário).

---

## 2. Anatomia do Card de Orçamento

Cada card possui 4 blocos claros:

1. **Cabeçalho:**
   - Esquerda: ícone da categoria (`resolveCategoryIconByKey(category.icon)` com a cor da categoria em caixa arredondada `size-9`) + nome da categoria (`truncate font-semibold`) + badge `Inativa` se `category.status === "INACTIVE"`.
   - Direita: **Badge de status de alerta**:
     - `ON_TRACK`: `variant="success"` (`No limite`);
     - `WARNING`: `variant="warning"` (`Atenção`);
     - `EXCEEDED`: `variant="destructive"` (`Estourado`).

2. **Progresso e Valores:**
   - Linha superior: valor gasto em destaque (`text-lg font-bold tabular-nums`, respeitando `hideValues`) + `"de R$ X,XX"` (`text-xs text-muted-foreground tabular-nums`) à direita;
   - **Barra de progresso acessível** (`role="progressbar"`, `aria-valuenow`, `aria-valuemin={0}`, `aria-valuemax={100}`):
     - Trilha `h-2.5 rounded-full bg-muted overflow-hidden`;
     - Preenchimento `width: Math.min(100, usagePercentage)%` colorido conforme `alertStatus` (`bg-emerald-600` / `bg-amber-500` / `bg-rose-600`);
   - Linha inferior:
     - Esquerda: `Restam R$ X,XX` (verde/neutro) ou `Excedido em R$ X,XX` (vermelho) em `tabular-nums`;
     - Direita: percentual formatado (`72,5%`, `85,0%`, `112,0%`) em `font-semibold tabular-nums`.

3. **Pendências e Observação (opcionais):**
   - Se `pendingAmount > 0`: faixa discreta com ícone `Clock` informando `+ R$ Y,YY pendente` (respeitando `hideValues`);
   - Se `notes`: texto `line-clamp-2 text-xs text-muted-foreground` com `title={item.notes}`.

4. **Rodapé de ações:**
   - Botão **Editar** (`variant="outline" size="sm"`, `Pencil`);
   - Botão **Excluir** (`variant="destructive" size="icon-sm"`, `Trash2` abrindo `Dialog` de confirmação).

---

## 3. Modal de Criação / Edição (`BudgetFormDialog`)

- `DialogContent` com `max-w-md`.
- Banner `role="alert"` no topo quando `errors.root?.message` existir.
- **Campos:**
  1. **Competência:** badge/caixa somente leitura (`Dezembro 2026`);
  2. **Categoria:**
     - Criação: `<Select>` exibindo apenas categorias `ACTIVE` que **ainda não possuem orçamento** na competência (se todas já estiverem orçadas, exibe aviso claro e desabilita submit);
     - Edição: exibição somente leitura com ícone, cor e nome da categoria (não editável, conforme contrato do `PATCH`);
  3. **Limite mensal (R$):** `<Controller>` + `<NumericFormat customInput={Input} thousandSeparator="." decimalSeparator="," allowedDecimalSeparators={[","]} decimalScale={2} allowNegative={false} allowLeadingZeros={false} />` — rejeita qualquer ambiguidade BRL;
  4. **Observação (opcional):** `<textarea rows={3} maxLength={300}>` com contador de caracteres opcional (`N/300`).
- **Rodapé:** `Cancelar` + `Criar orçamento` / `Salvar alterações` (`w-full sm:w-auto`).

---

## 4. Modal de Alerta na Exclusão de Categoria (`/categories`)

Componente dedicado `CategoryDeleteDialog` (em `frontend/components/categories/category-delete-dialog.tsx`):
- Recebe `category: CategoryDto | null`, `open`, `onOpenChange`, `onDeleted`.
- Ao abrir para uma categoria personalizada, chama `categoriesService.getCategoryDeletionImpact(category.id)`:
  - Enquanto carrega: exibe estado discreto `"Verificando vínculos da categoria..."` e mantém o botão de confirmação desabilitado;
  - Se `linkedTransactionsCount > 0` (`!canDelete`): alerta em destaque vermelho/âmbar informando *"Esta categoria possui N transação(ões) vinculada(s) e não pode ser excluída. Desative-a para preservá-la no histórico."* e oculta/desabilita o botão de excluir;
  - Se `canDelete`: exibe quadro de alerta (`AlertTriangle`) listando explicitamente os efeitos com as contagens exatas:
    - **Orçamentos:** `linkedBudgetsCount > 0` → *"X orçamento(s) vinculado(s) a esta categoria serão excluídos permanentemente."* (se `0`, *"Nenhum orçamento vinculado será afetado."*);
    - **Recorrências:** `linkedActiveRecurringCount > 0` → *"Y recorrência(s) ativa(s) vinculada(s) serão desativadas e ficarão sem categoria."* (se `0`, omitir ou indicar `"Nenhuma recorrência ativa vinculada."`).
- Botões: `Cancelar` (`autoFocus`) e `Excluir categoria` (`variant="destructive"`).
