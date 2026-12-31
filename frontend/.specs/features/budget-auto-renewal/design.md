# Design Frontend — Renovação Automática de Orçamentos (`budget-auto-renewal`)

## 1. Contrato de Serviço (`frontend/services/budgets.service.ts`)

- Adicionar `autoRenew: boolean` em `BudgetDto`.
- Adicionar `autoRenew?: boolean` em `CreateBudgetPayload` e `UpdateBudgetPayload`.

---

## 2. Formulário (`frontend/components/budgets/budget-form-dialog.tsx`)

- Incluir `autoRenew: z.boolean()` no `budgetFormSchema` (`defaultValues`: `false` na criação, `budgetToEdit.autoRenew` na edição).
- Renderizar um card compacto clicável (`rounded-xl border border-border/80 bg-muted/30 px-3.5 py-3`) entre **Limite mensal** e **Observação (opcional)**:
  - Ícone `Repeat` (`lucide-react`), título `"Repetir todo mês"` e descrição curta `"Renova automaticamente este limite na virada do mês enquanto a categoria estiver ativa."`;
  - Controle `<button type="button" role="switch" aria-checked={autoRenew} aria-label="Repetir orçamento todo mês" ...>` estilizado com as cores da marca (`bg-[#015363] dark:bg-[#00C7C4]` quando ativo, `bg-muted-foreground/30` quando inativo), foco visível (`focus-visible:ring-2 focus-visible:ring-ring`) e alvo de toque confortável no mobile.
- Em `onSubmit`:
  - Criação: enviar `autoRenew: values.autoRenew`;
  - Edição: enviar `autoRenew: values.autoRenew` junto de `limitAmount` e `notes`.

---

## 3. Cards de Orçamento (`frontend/components/budgets/budgets-grid.tsx`)

- Na linha de metadados logo abaixo do título/limite (ou junto do rodapé de "Restam ..."), quando `item.autoRenew` for `true`, renderizar um selo discreto:
  - `<span className="inline-flex items-center gap-1 rounded-full border border-teal-500/25 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-[#015363] dark:border-[#00C7C4]/30 dark:bg-[#00C7C4]/10 dark:text-[#00C7C4]">` com `<Repeat className="size-3" aria-hidden="true" /> Repete todo mês</span>`.
- Garantir que o layout continue limpo em telas estreitas (`360px`) sem quebrar o alinhamento dos badges de alerta (`No limite`, `Atenção`, `Estourado`).
