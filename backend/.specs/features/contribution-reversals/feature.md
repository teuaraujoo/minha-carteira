# Feature: Estorno de Contribuições (Metas e Grupos) + Endurecimento de Datas em Metas

## Contexto e Motivação
1. **Inconsistência em `DELETE /api/v1/transactions/:transactionId`:** `PrismaTransactionRepository.softDelete` executa exclusão lógica (`deletedAt`) e estorna o saldo da conta, sem acionar o `ON DELETE RESTRICT` das tabelas `goal_contributions` e `group_contributions`. Assim, excluir uma transação originada por contribuição estornava a conta enquanto mantinha o saldo acumulado na meta ou no grupo.
2. **Validação estrita de datas em Metas (`goal.schemas.ts`):** `z.coerce.date()` aceita booleanos (`true`), números e datas fora de faixa. Deve validar explicitamente formatos string (`YYYY-MM-DD` / ISO-8601) e rejeitar valores inválidos.

*(Fora de escopo por decisão explícita do produto: lock em `updateGoal` e agregação SQL `GROUP BY` em `getSeriesByGoal`.)*

## Requisitos Funcionais

### RF-01 — Tipo de Contribuição (`kind`) e `transactionId` opcional
- `goal_contributions` e `group_contributions` devem suportar o enum `ContributionKind` (`CONTRIBUTION` | `REVERSAL`), com default `CONTRIBUTION`.
- `transaction_id` passa a ser opcional (`UUID NULL`, mantendo `UNIQUE` parcial/normal para valores não nulos) para que registros de estorno (`REVERSAL`) não precisem de nova transação financeira, mantendo `transaction_id` preenchido nas contribuições originais (`CONTRIBUTION`).
- Adicionar `reversed_contribution_id` (`UUID NULL UNIQUE`) referenciando a contribuição original (`ON DELETE SET NULL` ou `ON DELETE CASCADE`) para impedir estorno duplicado em nível de banco.
- Manter `CHECK ("amount" > 0)` (o sinal negativo/down é representado por `kind = REVERSAL`).

### RF-02 — Checagem de impacto no clique (`GET /api/v1/transactions/:transactionId/deletion-impact`)
- Endpoint autenticado (`401` sem sessão válida) e isolado por `userId` (`404` se a transação não existir, pertencer a outro usuário ou já estiver com `deletedAt != null`).
- Retorna `{ data: TransactionDeletionImpactDto }` informando:
  - `transactionId`: UUID da transação.
  - `hasLinkedContribution`: booleano.
  - `canDelete`: booleano (`false` apenas quando a transação estiver vinculada a um grupo com `status !== "ACTIVE"`, ou seja `COMPLETED` ou `CANCELLED`).
  - `blockReason`: string explicativa em PT-BR quando `canDelete === false`, ou `null`.
  - `linkedContribution`: `null` ou objeto com:
    - `targetType`: `"GOAL"` | `"GROUP"`
    - `contributionId`: UUID
    - `targetId`: UUID da meta ou do grupo
    - `targetName`: nome da meta ou do grupo
    - `targetStatus`: status atual (`ACTIVE` | `PAUSED` | `COMPLETED` | `CANCELLED`)
    - `amount`: valor positivo da contribuição (`number`)
    - `alreadyReversed`: booleano
    - `goalRemainsCompleted`: booleano (`true` quando `targetType === "GOAL"` e `targetStatus === "COMPLETED"` / `completedAt !== null`)

### RF-03 — Exclusão lógica atômica com estorno ("down") em `DELETE /api/v1/transactions/:transactionId`
- Executado integralmente dentro de uma única `prisma.$transaction`:
  1. Verifica se existe contribuição `CONTRIBUTION` vinculada à transação (em `goal_contributions` ou `group_contributions`) que ainda não foi estornada.
  2. **Se vinculada a Grupo:**
     - Valida que o grupo está `ACTIVE`. Se o grupo estiver `COMPLETED` ou `CANCELLED`, lança `409 Conflict` (`"Não é possível excluir uma transação vinculada a um grupo já encerrado."`) e aborta sem alterar nada.
     - Se o membro saiu (`LEFT`/`REMOVED`), suas contribuições continuam válidas no histórico; enquanto o grupo estiver `ACTIVE`, o estorno da própria transação continua respeitando a regra de grupo ativo (não altera status de membro).
     - Cria registro em `group_contributions` com `kind = "REVERSAL"`, `transactionId = null`, `reversedContributionId = original.id`, `amount = original.amount`, `description = "Estorno de contribuição (transação excluída)"`, `contributedAt = now`.
     - Decrementa `groups.amount` atomicamente com piso `0` (`GREATEST(amount - original.amount, 0)`), sem alterar `groups.status`.
  3. **Se vinculada a Meta:**
     - Cria registro em `goal_contributions` com `kind = "REVERSAL"`, `transactionId = null`, `reversedContributionId = original.id`, `amount = original.amount`, `description = "Estorno de contribuição (transação excluída)"`, `contributedAt = now`.
     - Decrementa `goals.current_amount` atomicamente com piso `0` (`GREATEST(current_amount - original.amount, 0)`).
     - **Regra obrigatória:** se a meta já foi concluída (`completedAt !== null` ou `status === "COMPLETED"`), **ela NÃO volta** para `ACTIVE` e `completedAt` permanece inalterado.
  4. Marca `transactions.deletedAt = now` e estorna `accounts.currentBalance` (se `CONFIRMED`), mantendo a atomicidade total.

### RF-04 — Histórico e Séries Temporais de Contribuições com `REVERSAL` ("down")
- `GoalContribution` / `GoalContributionDto` e `GroupContribution` / `GroupContributionDto` passam a expor `kind: "CONTRIBUTION" | "REVERSAL"` e `transactionId: string | null`.
- `getSeriesByGoal` e `getSeriesByGroup`:
  - `CONTRIBUTION` soma `+amount` no dia (`totalAmount`) e no acumulado (`cumulativeAmount`).
  - `REVERSAL` subtrai `-amount` no dia (`totalAmount`, podendo ser negativo naquele dia) e no acumulado (`cumulativeAmount`, com piso `0`), refletindo visualmente o "down" no gráfico.

### RF-05 — Validação estrita de datas em `goal.schemas.ts` (Ponto 5)
- Substituir `z.coerce.date()` em `createGoalSchema.targetDate`, `updateGoalSchema.targetDate` e `createGoalContributionSchema.contributedAt` por parser Zod estrito que aceita apenas strings de data civil `YYYY-MM-DD` ou ISO-8601 com data de calendário válida (rejeitando booleanos, números, strings arbitrárias e datas inexistentes como `2026-02-31` ou anos fora da faixa `1900..2100`).

## Critérios de Aceite
- [ ] Migration `migration.sql` + `down.sql` criada, validada com `yarn prisma:validate` e `yarn prisma:generate`.
- [ ] `GET /api/v1/transactions/:transactionId/deletion-impact` coberto por testes (`401`, `404`, transação comum, meta ativa, meta concluída, grupo ativo, grupo encerrado/cancelado).
- [ ] `DELETE /api/v1/transactions/:transactionId` coberto por testes garantindo: estorno atômico em Meta (sem reverter `completedAt`/`COMPLETED`), estorno atômico em Grupo `ACTIVE`, bloqueio `409` em Grupo `COMPLETED`/`CANCELLED`, e preservação do fluxo normal em transações sem vínculo.
- [ ] `getSeriesByGoal` e `getSeriesByGroup` refletem corretamente `REVERSAL` como queda ("down") no acumulado.
- [ ] `goal.schemas.ts` rejeita booleanos, números e datas inválidas (`400`) e aceita `YYYY-MM-DD` e ISO-8601 válidos.
- [ ] `yarn tsc --noEmit` com `0` erros em `src/` e suítes de testes passando.
