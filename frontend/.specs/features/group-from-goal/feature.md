# Feature (Frontend): Transformar Meta em Grupo

## Requisitos Funcionais

### RF-FE-01 — Suporte ao Status `CONVERTED` em Metas
- Atualizar `GoalStatus` em `frontend/services/goals.service.ts` para incluir `"CONVERTED"` e adicionar `convertedGroupId: string | null` em `GoalSummaryDto`.
- Atualizar `frontend/components/goals/goal-catalog.ts` com rótulo `"Convertida"` e estilo de badge para `CONVERTED`.
- Na listagem (`/goals`) e no detalhe (`/goals/[goalId]`):
  - Exibir o selo `"Convertida"` e um link direto `"Ver grupo"` apontando para `/groups/${convertedGroupId}` (quando `convertedGroupId` existir).
  - Desabilitar/ocultar ações de edição, pausa, retomada, aporte e nova conversão para metas `CONVERTED`.
  - Adicionar filtro de aba/status `"Convertidas"` na listagem de metas (ou exibi-las claramente na aba "Todas").

### RF-FE-02 — Fluxo "Transformar em grupo" na Tela de Detalhe da Meta (`/goals/[goalId]`)
- Exibir o botão **"Transformar em grupo"** quando:
  - `goal.status === "ACTIVE"` → habilitado diretamente.
  - `goal.status === "COMPLETED"` → habilitado (no modal, exige informar um valor-alvo maior que o acumulado).
  - `goal.status === "PAUSED"` → desabilitado com tooltip/texto explicativo (*"Retome a meta antes de transformá-la em grupo"*), ou oculto com explicação clara.
  - `goal.status === "CONVERTED"` → substituído pelo botão/link **"Ver grupo"** (`/groups/[convertedGroupId]`).
- Criar componente `frontend/components/goals/convert-goal-to-group-dialog.tsx`:
  - Pré-preenche nome, descrição, valor-alvo e data-alvo a partir da meta.
  - Exibe destaque informativo claro do valor que já entrará como contribuição inicial do usuário no grupo (ex.: *"R$ 500,00 já acumulados entrarão como sua contribuição inicial no grupo, sem debitar novamente sua conta."* ou *"Esta meta ainda não possui aportes; o grupo será criado com saldo inicial R$ 0,00."*).
  - Quando a meta estiver `COMPLETED`, destaca e valida no formulário que o novo valor-alvo do grupo deve ser estritamente maior que `goal.currentAmount`.
  - Permite selecionar amigos aceitos (carregados via `friendshipsService.listFriends`) para já enviar convites na criação do grupo.
  - Ao confirmar, chama `groupsService.createGroupFromGoal(payload)`, exibe toast de sucesso e redireciona para `/groups/${createdGroup.id}`.

### RF-FE-03 — Serviço de Grupos
- Em `frontend/services/groups.service.ts`: adicionar `CreateGroupFromGoalPayload` e método `createGroupFromGoal(payload)` chamando `POST /api/v1/groups/from-goal`.

## Critérios de Aceite
- [ ] Botão "Transformar em grupo" funciona para metas `ACTIVE` (com R$ 0 ou valor acumulado) e `COMPLETED` (exigindo meta maior), bloqueado para `PAUSED`, e substituído por "Ver grupo" para `CONVERTED`.
- [ ] Modal pré-preenche dados da meta, mostra aviso claro de transferência de saldo sem novo débito e permite convidar amigos.
- [ ] Redirecionamento automático para `/groups/[groupId]` mostrando o valor acumulado e histórico migrado.
- [ ] `yarn lint`, `yarn tsc --noEmit` e `yarn build` passam com 0 erros e 0 warnings.
