# Feature: Criar Grupo a partir de uma Meta Existente

## Contexto e Motivação
Um usuário pode começar juntando dinheiro sozinho em uma Meta pessoal (por exemplo, R$ 1.000,00 de objetivo com R$ 500,00 já acumulados — ou ainda R$ 0,00) e depois decidir transformar esse objetivo em um Grupo compartilhado com amigos, já entrando no grupo com o valor acumulado até o momento sem debitar novamente suas contas bancárias.

## Requisitos Funcionais

### RF-01 — Novo Status `CONVERTED` e Vínculo com o Grupo em `goals`
- Adicionar o valor `CONVERTED` ao enum `GoalStatus` (`ACTIVE` | `PAUSED` | `COMPLETED` | `CONVERTED`).
- Adicionar a coluna opcional única `converted_group_id` (`UUID NULL UNIQUE`) em `goals` referenciando `groups(id)` (`ON DELETE SET NULL`), registrando o grupo gerado a partir da meta.
- Expor `convertedGroupId: string | null` em `GoalSummaryDto` / `GoalDetailDto`.
- Metas com status `CONVERTED` tornam-se somente leitura:
  - Bloquear novas contribuições (`POST /api/v1/goals/:goalId/contributions`) com `409 Conflict`.
  - Bloquear edição/mudança de status (`PATCH /api/v1/goals/:goalId`) com `409 Conflict`.
  - Bloquear reconversão para grupo com `409 Conflict`.

### RF-02 — Regras de Elegibilidade para Conversão
- **Meta `ACTIVE`:** sempre elegível para conversão.
  - Se o usuário não informar um novo valor-alvo (`goal`), herda `targetAmount` da meta.
  - Se o usuário informar um novo `goal` não-nulo e `currentAmount > 0`, o novo `goal` deve ser estritamente maior que `currentAmount` (`400 Validation Error` caso contrário).
- **Meta `PAUSED`:** **não elegível** (`409 Conflict` — *"Metas pausadas não podem ser convertidas em grupo. Retome a meta antes de converter."*).
- **Meta `COMPLETED`:** elegível **apenas** quando o usuário informar um novo valor-alvo (`goal`) estritamente maior que `currentAmount` (e maior que o `targetAmount` anterior, quando houver). Caso contrário, rejeitar com `400 Validation Error` (*"Para converter uma meta já concluída em grupo, informe um valor-alvo maior que o valor acumulado."*).
- **Meta `CONVERTED`:** **não elegível** (`409 Conflict` — *"Esta meta já foi convertida em um grupo."*).

### RF-03 — Endpoint `POST /api/v1/groups/from-goal` (Autenticado + CSRF)
- Recebe payload estrito (`.strict()`):
  - `goalId`: UUID obrigatório da meta pertencente ao usuário autenticado (`404` anti-IDOR se não pertencer ao usuário).
  - `name`: string opcional (`2..80` chars; padrão = `goal.name`).
  - `description`: string opcional/nullable (`<= 255` chars; padrão = `goal.description`).
  - `goal`: valor monetário positivo opcional/nullable (`<= 999_999_999_999.99`, 2 casas decimais; padrão = `goal.targetAmount`).
  - `targetDate`: data estrita opcional/nullable (`YYYY-MM-DD` ou ISO-8601; padrão = `goal.targetDate`).
  - `inviteeIds`: array opcional de UUIDs de amigos aceitos (validados via `FriendshipsService.areFriends`; `403 Forbidden` se algum não for amigo).
- Retorna `201 Created` com `{ data: GroupDetailDto }` (ou `GroupSummaryDto` + `convertedGoalId`, conforme SDD).

### RF-04 — Conversão Atômica e Migração de Contribuições sem Novo Débito
Executado integralmente dentro de uma única `prisma.$transaction`:
1. Trava/valida atomicamente o estado da meta (`WHERE id = goalId AND user_id = userId AND status IN ('ACTIVE', 'COMPLETED') AND converted_group_id IS NULL`) evitando dupla conversão concorrente (`409 Conflict`).
2. Cria o `Group` com `status = "ACTIVE"`, `amount = goal.currentAmount`, `goal = effectiveGoal`, `name`, `description`, `targetDate`, além do `GroupMember` do criador (`role = "OWNER"`, `status = "ACCEPTED"`) e dos `inviteeIds` (`role = "MEMBER"`, `status = "PENDING"`).
3. **Sem debitar nenhuma conta bancária**, migra todas as contribuições da meta (`goal_contributions`) para `group_contributions`:
   - Preserva `amount`, `accountId`, `userId`, `kind` (`CONTRIBUTION` e `REVERSAL`), `transactionId`, `contributedAt` e `description`.
   - Mapeia os IDs das contribuições `CONTRIBUTION` originais para que cada linha `REVERSAL` aponte para o novo `id` correspondente via `reversedContributionId`.
   - Remove os registros de `goal_contributions` na mesma transação antes da inserção em `group_contributions` (para liberar o vínculo único `1:1` de `transaction_id` sem violar `UNIQUE`).
   - Se `goal.currentAmount === 0` e não houver contribuições, o grupo nasce com `amount = 0` e histórico vazio.
4. Atualiza a meta original para `status = "CONVERTED"` e `convertedGroupId = newGroup.id` (mantendo `currentAmount` como registro histórico do valor acumulado no momento da conversão).
5. A partir da conversão, o criador já possui `totalContributed = goal.currentAmount` no grupo, o gráfico do grupo reflete o histórico real das datas dos aportes e qualquer exclusão futura de transação vinculada em `/transactions` passa a apontar automaticamente para o Grupo.

## Critérios de Aceite
- [ ] Migration idempotente + `down.sql` adicionando `CONVERTED` a `GoalStatus` e `converted_group_id` em `goals`.
- [ ] `POST /api/v1/groups/from-goal` coberto por testes para: meta `ACTIVE` zerada (`R$ 0`), meta `ACTIVE` com aportes (`R$ 500` de `R$ 1.000`), meta com aportes + estorno (`REVERSAL`), meta `COMPLETED` com valor-alvo maior (permitido) e menor/igual (rejeitado `400`), meta `PAUSED` (`409`), dupla conversão (`409`), não-amigo (`403`), anti-IDOR (`404`) e zero débito adicional na conta.
- [ ] Meta `CONVERTED` rejeita `PATCH` e `POST /contributions` com `409 Conflict`.
- [ ] Integração com Swagger/OpenAPI atualizada caso a branch do Swagger já esteja integrada à base.
- [ ] `yarn prisma:validate`, `yarn prisma:generate`, `yarn tsc --noEmit` (`src/`) e testes automatizados passando.
