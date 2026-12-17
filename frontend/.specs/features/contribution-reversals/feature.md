# Feature (Frontend): Modal de Impacto/Estorno em Transações, Visualização de "Down" e Segurança em `goalId`

## Requisitos Funcionais

### RF-FE-01 — Modal de exclusão de transação com checagem no clique (Opção 2)
- Em `frontend/services/transactions.service.ts`:
  - Adicionar tipos `TransactionDeletionImpactDto` e `LinkedContributionImpactDto`.
  - Adicionar `transactionsService.getDeletionImpact(transactionId)` chamando `GET /api/v1/transactions/${encodeURIComponent(transactionId)}/deletion-impact`.
  - Usar `encodeURIComponent(transactionId)` também nos métodos `getTransactionById`, `confirmTransaction` e `deleteTransaction`.
- Criar componente `frontend/components/transactions/transaction-delete-dialog.tsx` (seguindo o padrão visual e de acessibilidade de `CategoryDeleteDialog`):
  - Ao abrir para uma transação, busca `getDeletionImpact(transaction.id)` com proteção contra race condition (`active = true`).
  - **Estado loading:** exibe indicador de verificação de vínculos; botão de confirmar desabilitado.
  - **Transação sem vínculo (`hasLinkedContribution === false`):** exibe confirmação limpa de exclusão informando que o saldo da conta será estornado (se `CONFIRMED`).
  - **Transação vinculada a Meta (`targetType === "GOAL"`):**
    - Exibe alerta visual (âmbar) informando explicitamente o risco: o valor será retirado da meta **"{targetName}"** e registrado como um **estorno (down)** no histórico da meta.
    - Se `goalRemainsCompleted === true`, exibe aviso adicional claro: *"Esta meta já foi marcada como concluída e permanecerá concluída mesmo após a retirada do valor."*
    - Botão de confirmação explícito (ex.: `"Excluir e estornar da meta"`).
  - **Transação vinculada a Grupo `ACTIVE` (`targetType === "GROUP"` e `canDelete === true`):**
    - Exibe alerta visual (âmbar) informando explicitamente o risco: o valor será retirado do grupo **"{targetName}"** e registrado como um **estorno (down)** visível no histórico do grupo.
    - Botão de confirmação explícito (ex.: `"Excluir e estornar do grupo"`).
  - **Transação vinculada a Grupo encerrado/cancelado (`canDelete === false`):**
    - Exibe alerta destrutivo (`role="alert"`) com `blockReason` informando que não é possível excluir transações de grupos encerrados/cancelados, e mantém o botão de confirmar desabilitado.
- Integrar `TransactionDeleteDialog` em `frontend/app/transactions/page.tsx` para ambos os acionadores (tabela `TransactionsTable` e modal `TransactionDetailDialog`).

### RF-FE-02 — Exibição de Estornos ("down") em Metas e Grupos
- Atualizar `GoalContributionDto` (`frontend/services/goals.service.ts`) e `GroupContributionDto` (`frontend/services/groups.service.ts`) com `kind: "CONTRIBUTION" | "REVERSAL"` e `transactionId: string | null`.
- Em `frontend/app/goals/[goalId]/page.tsx` e `frontend/app/groups/[groupId]/page.tsx`:
  - Na lista de histórico de contribuições, quando `kind === "REVERSAL"`:
    - Exibir badge semântico de estorno (ex.: `"Estorno"` em tom vermelho/destrutivo).
    - Exibir valor com sinal negativo (`- R$ ...`) em cor destrutiva, diferenciando visualmente dos aportes positivos (`+ R$ ...` em verde/primária).
  - Os gráficos `GoalContributionsChart` e `GroupContributionsChart` já consomem `cumulativeAmount` — garantir que a formatação de tooltip e eixo Y lide corretamente com quedas ("down") e valores `0`.

### RF-FE-03 — Proteção de `goalId` contra path traversal (Ponto 6)
- Em `frontend/services/goals.service.ts`: aplicar `encodeURIComponent(goalId)` em `getGoalById`, `updateGoal`, `deleteGoal`, `contribute` e `listContributions`.
- Em `frontend/app/goals/[goalId]/page.tsx`: validar `goalId` contra regex UUID v4/padrão antes de chamar `goalsService`; se inválido, não disparar chamadas à API e renderizar estado amigável de "Meta não encontrada" com link para `/goals`.

## Critérios de Aceite
- [ ] Modal de exclusão em `/transactions` consulta `deletion-impact` no clique e exibe os alertas corretos para transação comum, meta ativa, meta concluída, grupo ativo e grupo encerrado.
- [ ] Históricos de `/goals/[goalId]` e `/groups/[groupId]` destacam contribuições `REVERSAL` com badge `"Estorno"` e valor negativo.
- [ ] `goalsService` usa `encodeURIComponent(goalId)` em todos os métodos e `/goals/[goalId]` valida UUID antes de chamar a API.
- [ ] `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam sem erros nem warnings.
