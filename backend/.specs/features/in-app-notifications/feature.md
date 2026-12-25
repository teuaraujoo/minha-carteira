# Feature: Módulo de Notificações In-App e Preferências — Backend

## 1. Contexto e Objetivo

Atualmente o aplicativo exibe apenas notificações estáticas no cabeçalho e não possui persistência nem motor de eventos in-app. Esta feature cria o módulo completo `notifications` no backend para centralizar avisos acionáveis e informativos de todos os 4 domínios do Minha Carteira (**Social**, **Metas e Grupos**, **Financeiro/Orçamentos** e **Segurança**), com preferências configuráveis por categoria, geração sob demanda com deduplicação para avisos baseados em data e exclusão individual pelo usuário.

## 2. Requisitos Funcionais

### RF-01 — Persistência de Notificações e Preferências
- Criar tabela `notifications` vinculada a `users` (`onDelete: Cascade`), contendo:
  - `id` (UUID), `userId` (UUID), `category` (`SOCIAL | GOALS_GROUPS | FINANCE | SECURITY`), `type` (enum tipado), `title` (até 120 chars), `message` (até 400 chars);
  - `actionUrl` (rota interna opcional, ex.: `/friends`, `/groups/:id`, `/goals/:id`, `/budgets`, `/transactions`, `/settings`);
  - `actionType` (`"FRIEND_REQUEST" | "GROUP_INVITE" | null`) e `actionEntityId` (UUID da amizade ou do grupo para ações inline Aceitar/Recusar);
  - `actionResolved` (boolean, default `false` — marcado `true` quando o convite é aceito/recusado);
  - `metadata` (JSON opcional), `dedupeKey` (até 160 chars, único por `userId` quando não nulo), `readAt` (`DateTime?`), `createdAt`.
- Criar tabela `notification_preferences` (1:1 com `users`, `onDelete: Cascade`):
  - `socialEnabled`, `goalsGroupsEnabled`, `financeEnabled`, `securityEnabled` (todos `true` por padrão; retorno padrão com tudo `true` mesmo sem linha gravada).

### RF-02 — Endpoints HTTP (`/api/v1/notifications`)
Todos exigem autenticação (`authenticate`) e isolamento estrito por `userId`; todas as mutações exigem `validateCsrf`:
1. `GET /api/v1/notifications` — query `{ page?, pageSize?, unreadOnly? }`:
   - Antes de listar, executa avaliação sob demanda (`evaluateTimeBasedNotifications`) com cooldown em memória de 5 minutos por usuário (best-effort — falha na avaliação nunca quebra a listagem).
   - Retorna `{ data: { items, unreadCount }, meta }` ordenado por `createdAt DESC`.
2. `PATCH /api/v1/notifications/:notificationId/read` — marca uma notificação pertencente ao usuário como lida (`readAt = now`, idempotente se já lida), retornando `200` com o item atualizado (ou `404` se não pertencer ao usuário).
3. `POST /api/v1/notifications/read-all` — marca todas as notificações não lidas do usuário como lidas, retornando `200` com `{ updatedCount }`.
4. `DELETE /api/v1/notifications/:notificationId` — exclui definitivamente uma notificação pertencente ao usuário (`204 No Content`, ou `404` se inexistente/outro usuário).
5. `GET /api/v1/notifications/preferences` — retorna `{ socialEnabled, goalsGroupsEnabled, financeEnabled, securityEnabled }`.
6. `PATCH /api/v1/notifications/preferences` — atualiza qualquer subconjunto das 4 flags booleanas (Zod `.strict()`, exigindo ao menos 1 campo), retornando `200` com o objeto atualizado.

### RF-03 — Gatilhos por Ação (Best-Effort e Respeitando Preferências)
Toda emissão verifica primeiro se a categoria correspondente está habilitada nas preferências do usuário destinatário e captura erros internamente com log `warn` para **nunca abortar a operação principal**:
1. **Social (`SOCIAL`):**
   - **Convite de amizade recebido (`FRIEND_REQUEST_RECEIVED`):** ao enviar solicitação de amizade (`FriendshipsService.sendRequest`), notifica `addresseeId` com `actionType: "FRIEND_REQUEST"`, `actionEntityId: friendship.id`, `actionUrl: "/friends"`.
   - **Amizade aceita (`FRIEND_REQUEST_ACCEPTED`):** ao aceitar solicitação (`acceptRequest` ou aceite mútuo automático em `sendRequest`), notifica quem enviou o convite original (`actionUrl: "/friends"`) e marca como resolvida (`actionResolved: true`, `readAt = now`) a notificação de convite pendente para quem aceitou (também marca resolvida em `declineRequest`).
   - **Convite para grupo recebido (`GROUP_INVITE_RECEIVED`):** ao convidar amigo(s) (`GroupsService.createGroup`, `createGroupFromGoal`, `inviteFriend`), notifica cada convidado com `actionType: "GROUP_INVITE"`, `actionEntityId: groupId`, `actionUrl: "/groups"`. Ao aceitar ou recusar (`acceptInvite`/`declineInvite`), marca como resolvida a notificação de convite daquele grupo para o usuário.
   - **Novo aporte em grupo (`GROUP_CONTRIBUTION_RECEIVED`):** ao registrar contribuição em um grupo (`GroupsService.contribute`), notifica os demais membros com status `ACCEPTED` do grupo (`userId !== contributorId`) com `actionUrl: "/groups/:groupId"`.
2. **Metas e Grupos (`GOALS_GROUPS`):**
   - **Meta concluída (`GOAL_COMPLETED`):** quando `GoalsService.contribute` ou `updateGoal` fizer a meta transitar para `COMPLETED` (`previousStatus !== COMPLETED && updated.status === COMPLETED`), notifica o dono com `actionUrl: "/goals/:goalId"`.
   - **Estorno de contribuição ("down") (`CONTRIBUTION_REVERSED`):** ao excluir transação vinculada a meta ou grupo (`TransactionsService.deleteTransaction`), notifica o dono com `actionUrl: "/goals/:goalId"` ou `"/groups/:groupId"`.
3. **Financeiro e Orçamentos (`FINANCE`):**
   - **Alerta de orçamento 80% (`BUDGET_WARNING_80`) e 100% (`BUDGET_EXCEEDED_100`):** ao criar transação `EXPENSE` com status `CONFIRMED` ou confirmar uma `EXPENSE` pendente vinculada a uma categoria com orçamento na mesma competência (`year`/`month`), recalcula o percentual gasto:
     - Se `usagePercentage >= 100`: emite `BUDGET_EXCEEDED_100` com `dedupeKey: "budget:100:<budgetId>"` e `actionUrl: "/budgets"`;
     - Senão se `usagePercentage >= 80`: emite `BUDGET_WARNING_80` com `dedupeKey: "budget:80:<budgetId>"` e `actionUrl: "/budgets"`.
4. **Segurança (`SECURITY`):**
   - **Senha alterada (`PASSWORD_CHANGED`):** ao concluir redefinição de senha (`AuthService.confirmPasswordReset`), notifica o usuário com `actionUrl: "/settings"`.

### RF-04 — Gatilhos Sob Demanda Baseados em Data (`dedupeKey`)
Avaliados em `NotificationsService.evaluateTimeBasedNotifications(userId)` (cooldown de 5 minutos por `userId`, respeitando preferências):
1. **Prazo de Metas (`GOAL_DEADLINE_APPROACHING`, categoria `GOALS_GROUPS`):**
   - Para metas `ACTIVE` ou `PAUSED` do usuário com `targetDate` não nulo e `daysRemaining <= 30`:
     - Faixas: `30d` (16..30d), `15d` (8..15d), `7d` (1..7d), `today` (0d), `overdue` (<0d);
     - `dedupeKey: "goal:deadline:<tier>:<goalId>:<YYYY-MM-DD>"` (se o usuário mudar o prazo, a nova data permite novo alerta; na mesma faixa/data nunca duplica);
     - `actionUrl: "/goals/:goalId"`.
2. **Prazo de Grupos (`GROUP_DEADLINE_APPROACHING`, categoria `GOALS_GROUPS`):**
   - Para grupos `ACTIVE` em que o usuário é membro `ACCEPTED` com `targetDate` não nulo e `daysRemaining <= 30`:
     - Mesmas faixas (`30d`, `15d`, `7d`, `today`, `overdue`);
     - `dedupeKey: "group:deadline:<tier>:<groupId>:<YYYY-MM-DD>"`;
     - `actionUrl: "/groups/:groupId"`.
3. **Compromissos/Transações Pendentes (`TRANSACTION_PENDING_DUE`, categoria `FINANCE`):**
   - Para transações do usuário com `status = PENDING`, `deletedAt = null` e `transactionDate <= hoje` (vencendo hoje ou atrasadas):
     - Faixas: `today` (igual a hoje) ou `overdue` (anterior a hoje);
     - `dedupeKey: "tx:pending:<today|overdue>:<transactionId>:<YYYY-MM-DD>"`;
     - `actionUrl: "/transactions"`.

## 3. Requisitos Não Funcionais e Segurança

- **Anti-IDOR:** todas as leituras, marcações de leitura e exclusões filtram estritamente por `{ id, userId }`.
- **Segurança de dados:** nunca logar payloads sensíveis; `actionUrl` sempre gerada pelo backend como caminho relativo iniciado por `/` (nunca URL externa).
- **Resiliência:** falhas no módulo de notificações nunca devem reverter ou quebrar transações financeiras, amizades, grupos, metas ou redefinição de senha.
- **Compatibilidade retroativa:** dependências de notificação injetadas como parâmetros opcionais nos serviços existentes para não quebrar suítes de testes unitários existentes.
- **OpenAPI 3.1:** registrar as 6 rotas em `notifications.paths.ts` e atualizar contagem em `swagger.routes.test.ts`.
- **Banco de dados:** gerar migration idempotente e aplicar apenas no banco de homologação (conforme política do projeto).

## 4. Critérios de Aceitação

1. Migration criada, validada (`yarn prisma:validate`), aplicada em homologação e `PrismaClient` regenerado.
2. Todos os 6 endpoints de `/api/v1/notifications` respondendo conforme contrato, protegidos por auth + CSRF + anti-IDOR + Zod `.strict()`.
3. Todos os 4 blocos de gatilhos (Social, Metas/Grupos, Financeiro/Orçamentos e Segurança) emitindo notificações corretamente, respeitando preferências e deduplicação via `dedupeKey`.
4. Ações de aceitar/recusar amizade e grupo marcando as notificações acionáveis correspondentes como resolvidas.
5. Suíte de testes automatizados (unitários + rotas HTTP + Swagger) e `yarn tsc --noEmit` passando sem erros nos arquivos da entrega.
