# Design — Tela de transações recorrentes (`/recurring-transactions`)

## 1. Estrutura da Página (`frontend/app/recurring-transactions/page.tsx`)

Layout consistente com `frontend/app/categories/page.tsx` e `frontend/app/transactions/page.tsx` dentro de `<AppShell>`:

1. **Card de Cabeçalho e Resumo (`Card size="sm"`):**
   - Topo esquerdo: etiqueta `"AUTOMAÇÃO FINANCEIRA"`, badges (`N ativas`, `M inativas` se > 0) e título `Recorrências`.
   - Topo direito (empilha no mobile `flex-col items-stretch sm:flex-row sm:items-center`):
     - Botão de ocultar/exibir valores (`Eye` / `EyeOff`);
     - Grupo de filtro por status (`Ativas` | `Inativas` | `Todas`);
     - Botão primário **`+ Nova recorrência`**.
   - Faixa de métricas (`@container` com `grid-cols-1 @[360px]:grid-cols-2 @[760px]:grid-cols-4`):
     - `Regras ativas` (`integer`);
     - `Receitas ativas` (`currency`, `tone="positive"`);
     - `Despesas ativas` (`currency`, `tone="negative"`);
     - `Inativas` (`integer`, `tone={inactiveCount > 0 ? "warning" : "neutral"}`).

2. **Barra de Busca e Filtros (`Card size="sm"`):**
   - Busca por nome ou descrição (`Search` + `Input`);
   - `<Select>` de Tipo (`Todos os tipos`, `Receitas`, `Despesas`);
   - `<Select>` de Conta (`Todas as contas` + contas do usuário);
   - Ordenação (`Próxima ocorrência` -> `nextRunDate/asc`, `Maior valor` -> `amount/desc`, `Menor valor` -> `amount/asc`, `Nome (A–Z)` -> `name/asc`);
   - Contador `"Exibindo X de Y recorrências"` + botão `"Limpar filtros"`.

3. **Grade de Cards (`RecurringTransactionsGrid` — exclusivo em todos os viewports):**
   - Arquivo: `frontend/components/recurring-transactions/recurring-transactions-grid.tsx` (sem tabela no desktop e sem `recurring-transactions-list.tsx`).
   - Grid responsivo: `grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3`.
   - Estado de carregamento, estado vazio (com CTA para criar primeira recorrência ou limpar filtros) e paginação quando `meta.totalPages > 1`.

---

## 2. Anatomia do Card de Recorrência

Cada card representa uma `RecurringTransactionDto` e possui 4 faixas claras:

1. **Cabeçalho do card:**
   - Esquerda: ícone direcional (`ArrowUpRight` em verde para `INCOME`, `ArrowDownLeft` em vermelho para `EXPENSE`) + **`name`** (`truncate font-semibold`) + nome da conta vinculada (com bolinha da cor da conta).
   - Direita: **Badge de Status** (`Ativa` em `variant="success"` ou `Inativa` em `variant="warning"`).

2. **Valor e Categoria:**
   - **Valor** em destaque (`text-xl font-bold tabular-nums`, `+ R$ ...` em verde ou `- R$ ...` em vermelho, respeitando `hideValues`);
   - **Badge de Categoria** (ícone resolvido via `resolveCategoryIconByKey(category?.icon)` e cor da categoria, ou `"Sem categoria"` em cinza neutro) + `description` opcional (`line-clamp-2 text-xs text-muted-foreground`) quando preenchida.

3. **Metadados da agenda (grade compacta `grid-cols-2 min-[400px]:grid-cols-3 gap-2`):**
   - **Intervalo:** `formatRecurrenceCadence(frequency, interval)` (ex.: `"Mensal"`, `"Quinzenal"`, `"A cada 4 meses"`);
   - **Início:** `formatCivilDate(startDate)` (`DD/MM/YYYY`);
   - **Próxima ocorrência:** `formatCivilDate(nextRunDate)` (`DD/MM/YYYY`, com destaque sutil caso esteja ativa; se houver `endDate`, exibir informação discreta abaixo como `"Encerra em DD/MM/YYYY"`).

4. **Rodapé de ações do card:**
   - Botão **Editar** (`variant="outline" size="sm"`, ícone `Pencil` + texto `"Editar"`): abre `RecurringTransactionFormDialog` preenchido com a regra;
   - Botão **Desativar / Reativar** (`variant="outline" size="sm"`, ícone `Power` ou `RotateCcw`): alterna o status imediatamente via `/deactivate` ou `/reactivate`;
   - Botão **Excluir** (`variant="destructive" size="icon-sm"`, ícone `Trash2` abrindo `Dialog` de confirmação antes de chamar `DELETE /api/v1/recurring-transactions/:recurringId`).

---

## 3. Modal de Criação / Edição (`RecurringTransactionFormDialog`)

Mesmo padrão de `CategoryFormDialog` (`DialogContent` com `max-w-lg`, mantendo largura e paddings mobile de `dialog.tsx`):

- **Cabeçalho:** `"Nova recorrência"` ou `"Editar recorrência"` + subtítulo explicando que alterações valem para os próximos lançamentos.
- **Campos do formulário:**
  1. **Tipo (`type`):** seletor segmentado `Receita` / `Despesa` (igual ao `TransactionFormDialog`, omitindo `(Entrada)`/`(Saída)` abaixo de `sm` para não quebrar linha em `320px`);
  2. **Nome (`name`):** obrigatório, `2..80` chars (placeholder: `"Ex.: Salário mensal, Aluguel, Academia..."`);
  3. **Valor (`amount`):** obrigatório, numérico positivo em BRL (`inputMode="decimal"`);
  4. **Conta (`accountId`)** e **Categoria (`categoryId`):** dois `<Select>` lado a lado a partir de `sm:` (`grid gap-4 sm:grid-cols-2`);
  5. **Periodicidade (Presets + Personalizada):**
     - `<Select>` principal com `Semanal`, `Quinzenal`, `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual`, `Personalizada...`;
     - Quando `"Personalizada..."` estiver selecionado, exibe linha inline: `"A cada"` + `<Input type="number" min={1} max={365} />` + `<Select>` (`dias`, `semanas`, `meses`, `anos`);
  6. **Datas (`startDate` e `endDate`):**
     - `Data de início` (`type="date"`, obrigatória) + `Data final (opcional)` (`type="date"`, opcional);
     - Dica automática quando `frequency === "MONTHLY"` e o dia de `startDate` for `>= 29`: *"Em meses mais curtos, o vencimento ajusta para o último dia do mês."*
  7. **Descrição (`description`):** `<textarea>` ou `<Input>` opcional até 500 caracteres (placeholder: `"Detalhes opcionais da cobrança ou receita..."`).
- **Rodapé:** `Cancelar` + `Criar recorrência` / `Salvar alterações`.

---

## 4. Catálogo de Presets (`frontend/components/recurring-transactions/recurring-catalog.ts`)

```ts
export const RECURRENCE_PRESETS = [
  { key: "WEEKLY_1", label: "Semanal", frequency: "WEEKLY", interval: 1 },
  { key: "WEEKLY_2", label: "Quinzenal", frequency: "WEEKLY", interval: 2 },
  { key: "MONTHLY_1", label: "Mensal", frequency: "MONTHLY", interval: 1 },
  { key: "MONTHLY_2", label: "Bimestral", frequency: "MONTHLY", interval: 2 },
  { key: "MONTHLY_3", label: "Trimestral", frequency: "MONTHLY", interval: 3 },
  { key: "MONTHLY_6", label: "Semestral", frequency: "MONTHLY", interval: 6 },
  { key: "YEARLY_1", label: "Anual", frequency: "YEARLY", interval: 1 },
] as const;
```

Helper `formatRecurrenceCadence(frequency, interval)`:
- Se encontrar `${frequency}_${interval}` em `RECURRENCE_PRESETS`, retorna `preset.label`;
- Caso contrário, retorna `"Diária"` / `"A cada N dias"` / `"A cada N semanas"` / `"A cada N meses"` / `"A cada N anos"`.

---

## 5. Contrato HTTP Alinhado com o Backend (`/api/v1/recurring-transactions`)

- `GET /api/v1/recurring-transactions`:
  - Query params aceitos: `page`, `pageSize`, `status` (`"ACTIVE" | "INACTIVE" | "ALL"`), `type` (`"INCOME" | "EXPENSE"`), `accountId`, `categoryId`, `frequency`, `search`, `sortBy` (`"nextRunDate" | "amount" | "name" | "createdAt"`), `sortOrder` (`"asc" | "desc"`).
  - Resposta `200`: `{ data: RecurringTransactionDto[], meta: { page, pageSize, total, totalPages, activeCount, inactiveCount, totalActiveIncome, totalActiveExpense } }`.
- `POST /api/v1/recurring-transactions` (`201`), `GET /api/v1/recurring-transactions/:recurringId` (`200`), `PATCH /api/v1/recurring-transactions/:recurringId` (`200`), `PATCH /api/v1/recurring-transactions/:recurringId/deactivate` (`200`), `PATCH /api/v1/recurring-transactions/:recurringId/reactivate` (`200`), `DELETE /api/v1/recurring-transactions/:recurringId` (`204`).
- Datas civis (`startDate`, `endDate`, `nextRunDate`) trafegam como strings `"YYYY-MM-DD"`; `amount` trafega como `number`. Erros retornam mensagens em Português do Brasil tratadas via `ApiClientError`.
