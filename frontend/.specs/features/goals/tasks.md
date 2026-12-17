# Plano de Implementação Frontend — Metas Individuais (`/goals`)

## Objetivo
Implementar o serviço, os componentes e as páginas de **Metas Individuais (`/goals` e `/goals/[goalId]`)** conectados à API `/api/v1/goals`, seguindo o Design System (`DESIGN.md`) e os padrões de `accounts` e `transactions`.

## Restrições globais
- Usar exclusivamente `apiRequest` (`frontend/services/api-client.ts`) para chamadas HTTP.
- Reutilizar componentes de `frontend/components/ui/` e formatadores de `frontend/lib/formatters.ts`.
- Textos de interface, labels e mensagens de toast em português brasileiro.

---

## Task 1: Serviço de API (`goals.service.ts`) e `AppShell`

**Arquivos:**
- Criar:
  - `frontend/services/goals.service.ts`
- Modificar:
  - `frontend/components/app-shell.tsx`

**Passos:**
- [ ] Definir DTOs (`GoalStatus`, `GoalSummaryDto`, `GoalDetailDto`, `GoalContributionDto`, `GoalContributionsResponseDto`) e métodos em `goals.service.ts` (`createGoal`, `listGoals`, `getGoalById`, `updateGoal`, `deleteGoal`, `contribute`, `listContributions`).
- [ ] Atualizar `pageTitles` em `frontend/components/app-shell.tsx` adicionando `"/goals": "Metas"`.

**Pronto quando:**
- Tipagens do serviço refletem exatamente os contratos do backend e `yarn tsc --noEmit` passa no frontend.

**Commit sugerido:**
`feat(frontend): add goals API service and navigation title`

---

## Task 2: Componentes do Módulo `goals`

**Arquivos:**
- Criar:
  - `frontend/components/goals/goal-catalog.ts`
  - `frontend/components/goals/goal-card.tsx`
  - `frontend/components/goals/goal-form-dialog.tsx`
  - `frontend/components/goals/goal-contribution-dialog.tsx`
  - `frontend/components/goals/goal-delete-dialog.tsx`
  - `frontend/components/goals/goal-contributions-chart.tsx`

**Passos:**
- [ ] Implementar catálogo de cores/ícones e labels de status (`ACTIVE`, `PAUSED`, `COMPLETED`).
- [ ] Implementar `GoalCard` com cor/ícone, barra de progresso, `remainingAmount` e `targetDate`.
- [ ] Implementar `GoalFormDialog` com suporte a criação, edição e reabertura (validando `targetAmount > currentAmount` quando a meta já foi batida).
- [ ] Implementar `GoalContributionDialog` integrado ao `accountsService` para selecionar conta ativa.
- [ ] Implementar `GoalDeleteDialog` com aviso explícito de perda do histórico de contribuições ao excluir a meta.
- [ ] Implementar `GoalContributionsChart` usando `components/ui/chart.tsx`.

**Pronto quando:**
- Todos os componentes compilam sem erros de TypeScript e respeitam o Design System.

**Commit sugerido:**
`feat(frontend): add goals components, dialogs, and contributions chart`

---

## Task 3: Páginas `/goals` e `/goals/[goalId]` e Verificação

**Arquivos:**
- Criar:
  - `frontend/app/goals/page.tsx`
  - `frontend/app/goals/[goalId]/page.tsx`

**Passos:**
- [ ] Implementar `/goals` com abas de filtro por status (`Todas`, `Ativas`, `Pausadas`, `Concluídas`), estado vazio e criação de nova meta.
- [ ] Implementar `/goals/[goalId]` com métricas (`Acumulado`, `Objetivo`, `Restante`, `Progresso`), ações de pausar/retomar/concluir/reabrir/editar/excluir/contribuir, gráfico e histórico de contribuições.
- [ ] Validar com `yarn lint` e `yarn build` no diretório `frontend`.

**Pronto quando:**
- Fluxo completo de criação, edição, pausa, conclusão, reabertura, contribuição e exclusão com confirmação funciona ponta a ponta com o backend e o build/lint do frontend passa sem erros.

**Commit sugerido:**
`feat(frontend): implement goals list and detail pages`
