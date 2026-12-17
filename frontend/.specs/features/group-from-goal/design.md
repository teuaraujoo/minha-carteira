# Design Técnico (Frontend) — Transformar Meta em Grupo

## 1. Componente `ConvertGoalToGroupDialog`
- Arquivo: `frontend/components/goals/convert-goal-to-group-dialog.tsx`
- Usar padrão de subcomponente com `key` (sem `setState` síncrono em `useEffect`) para evitar qualquer erro `react-hooks/set-state-in-effect` do React Compiler/ESLint.
- Carregar lista de amigos (`friendshipsService.listFriends(1, 50)`) quando o modal abrir com proteção `active = true`.
- Exibir banner informativo em tom ciano/petróleo (`border-[#00C7C4]/35 bg-[#00C7C4]/10`) explicando:
  - Valor já acumulado que entrará como contribuição inicial do criador (`formatCurrencyBRL(goal.currentAmount)`).
  - Garantia de que nenhum saldo adicional será debitado das contas.
  - Aviso de que a meta pessoal passará ao status **Convertida** (somente leitura) com link para o novo grupo.
- Validação client-side antes do envio:
  - Nome entre 2 e 80 caracteres.
  - Para meta `COMPLETED` (ou se usuário editar `goal` tendo `currentAmount > 0`): valor-alvo obrigatório e estritamente maior que `goal.currentAmount`.

## 2. Alterações em `/goals` e `/goals/[goalId]`
- `frontend/components/goals/goal-catalog.ts`: adicionar `CONVERTED: "Convertida"` em `GOAL_STATUS_LABEL` e badge styling compatível com o design system existente (ex.: tom índigo/ciano com ponto indicador).
- `frontend/components/goals/goal-card.tsx`: quando `goal.status === "CONVERTED"` e `goal.convertedGroupId`, exibir badge `"Convertida"` e link/botão discreto `"Ver grupo"`.
- `frontend/app/goals/[goalId]/page.tsx`:
  - Tratar `goal.status === "CONVERTED"` em modo somente leitura com botão primário `"Ver grupo"` (`/groups/${encodeURIComponent(goal.convertedGroupId)}`).
  - Exibir botão `"Transformar em grupo"` para `ACTIVE` e `COMPLETED`, e indicador/desabilitação clara para `PAUSED`.
