# Design Técnico: Correções de Responsividade Mobile/Tablet e Menu Híbrido de Ações

## 1. Visão Geral das Alterações por Componente

| Componente / Arquivo | Problema Resolvido | Estratégia Técnica |
| :--- | :--- | :--- |
| `components/notifications/notifications-bell.tsx` | Corte de `-42px` à esquerda no mobile `360px` | Usar `fixed inset-x-3 top-16 z-50` abaixo de `sm:` e `sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[23rem]` em telas maiores. |
| `components/ui/tabs.tsx` + `app/goals/page.tsx` + `app/friends/page.tsx` | Overflow de `+104px` em Metas e quebra em 3 linhas em Amigos | Adicionar `max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden` em `TabsList`; usar `w-full justify-start sm:w-fit` em Metas e faixa única `flex-nowrap` em Amigos. |
| `app/accounts/page.tsx` + `components/accounts/account-wallet-stack.tsx` + `account-preview-panel.tsx` | Overflow de `+47px` em `360px` / `+17px` em `390px` e sobreposição de `+ Nova conta` | Adicionar `grid-cols-1` e `min-w-0` nos filhos do grid em `/accounts` (modos Pilha e Grade); remover `showAddNotch={isFront}` em `AccountWalletStack` para eliminar colisão e duplicidade do botão `+ Nova conta`. |
| `app/budgets/page.tsx` | Colisão de filtros em Tablet `768px` e aperto de `Estourados` em `360px` | Alterar container de filtros para `grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_minmax(190px,220px)]`; status com `md:col-span-2 xl:col-span-1` e `grid grid-cols-2 gap-1 sm:inline-flex` com `min-h-9`. |
| `components/ui/icon-picker.tsx` + `components/goals/goal-form-dialog.tsx` + `components/groups/group-form-dialog.tsx` | Botão `Cancelar` cortado no fundo do modal em `360×800` e swatches `28px` | Reduzir altura do `IconPicker` no mobile (`max-h-32 sm:max-h-48`), aplicar `sticky bottom-0` no `DialogFooter` dos modais extensos no mobile e aumentar swatches de cor para `size-8`. |
| `components/transactions/transactions-table.tsx` | Tabela cortada em Tablet `768px` e violações Axe `nested-interactive` / `list` | Mudar cards vs tabela de `sm:` para `xl:` (`xl:hidden` / `hidden xl:block`) com `sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0`; substituir `<li role="button">` por `<button type="button">` interno separado da barra de ações. |
| `components/friends/friends-list.tsx` + `components/friends/friend-requests-list.tsx` | Overflow `+2px` e texto espremido no cartão de amigo em `360px` | Alterar `CardContent` para `flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`, com separador sutil acima das ações no mobile e `min-w-0` nos blocos de texto. |
| `components/ui/action-menu.tsx` *(novo)* + `app/goals/[goalId]/page.tsx` + `app/groups/[groupId]/page.tsx` + `components/accounts/account-detail-view.tsx` | Poluição visual com 5–6 botões simultâneos nos detalhes | Criar componente `ActionMenu` (botão `⋮` com `role="menu"`, `Escape`, clique fora, separador, itens `hiddenOnDesktop` e variante destrutiva) e aplicar o padrão híbrido nas 3 telas de detalhe. |

---

## 2. Contrato do Componente `ActionMenu`

```ts
export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  title?: string;
  variant?: "default" | "destructive";
  separatorBefore?: boolean;
  /** Permite exibir o item apenas no mobile quando já está exposto na barra em telas maiores. */
  mobileOnly?: boolean;
}
```

### Comportamento e Acessibilidade
- Gatilho `Button` (`variant="outline"`, `size="icon"`, `aria-haspopup="menu"`, `aria-expanded`, `aria-label="Mais ações"`).
- Popover `role="menu"` posicionado em `absolute right-0 top-full z-40 mt-1.5 min-w-52 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-1.5 shadow-lg`.
- Fecha ao pressionar `Escape`, clicar fora do container ou selecionar um item habilitado.
- Itens possuem `role="menuitem"`, `min-h-10` no mobile (`sm:min-h-9`), `cursor-pointer`, foco visível (`focus-visible:ring-2`) e suporte a `variant="destructive"` (texto vermelho + hover `bg-destructive/10`).
- Quando `items` visíveis estiverem vazios, o botão `⋮` não é renderizado.

---

## 3. Distribuição Híbrida de Ações por Tela de Detalhe

### 3.1. Detalhe da Meta (`/goals/[goalId]`)
- **Barra principal:**
  - Ação primária contextual: `Contribuir` (`ACTIVE`), `Retomar` (`PAUSED`) ou `Reabrir` (`COMPLETED`).
  - Ação secundária: `Editar`.
  - Ação desktop (`hidden sm:inline-flex`): `Concluir` (quando `goal.status !== "COMPLETED"`).
  - Gatilho **`⋮`**:
    - `Concluir meta` (`mobileOnly: true`, quando `goal.status !== "COMPLETED"`).
    - `Pausar meta` (quando `goal.status === "ACTIVE"`).
    - `Transformar em grupo` (desabilitado com explicação quando `goal.status === "PAUSED"`).
    - `Excluir meta` (`separatorBefore: true`, `variant: "destructive"`).

### 3.2. Detalhe do Grupo (`/groups/[groupId]`)
- **Barra principal:**
  - `Contribuir` (quando `group.status === "ACTIVE"`).
  - `Convidar amigo` (quando `group.status === "ACTIVE"`).
  - Gatilho **`⋮`**:
    - `Editar grupo` (quando `group.currentUserRole === "OWNER"`).
    - `Sair do grupo` (`variant: "destructive"`, quando `group.currentUserRole !== "OWNER"`).

### 3.3. Detalhe da Conta (`/accounts/[accountId]`)
- **Barra principal:**
  - `Nova movimentação` (primário, desabilitado se conta inativa).
  - `Editar`.
  - Botão ícone de exibir/ocultar saldos.
  - Gatilho **`⋮`**:
    - `Desativar conta` / `Reativar conta`.
    - `Excluir conta` (`separatorBefore: true`, `variant: "destructive"`, desabilitado com `title` explicativo quando houver movimentações vinculadas).

---

## 4. Plano de Verificação

1. `yarn tsc --noEmit`, `yarn lint` e `yarn build` no diretório `frontend/` do worktree isolado.
2. Reexecução da auditoria Playwright contra o servidor do worktree em `360×800`, `390×844`, `768×1024` e `1440×900` validando:
   - `horizontalOverflowPx === 0` em todas as telas;
   - Dropdown do sino sem corte à esquerda em `360×800`;
   - Modal *Nova meta individual* com botões totalmente visíveis em `360×800`;
   - `/budgets` sem colisão em `768×1024` e `360×800`;
   - `/transactions` em cartões no tablet `768×1024` e zero violações Axe `nested-interactive`/`list`;
   - Menu `⋮` funcional em `/groups/[groupId]` e `/accounts/[accountId]` (e `/goals/[goalId]` se houver meta aberta).
