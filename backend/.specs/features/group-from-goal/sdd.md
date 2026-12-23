# SDD — Criar Grupo a partir de uma Meta Existente

## 1. Modelo de Dados e Migration
Criar migration `backend/prisma/migrations/20261217120000_add_goal_converted_group/{migration.sql,down.sql}`:
- `ALTER TYPE "GoalStatus" ADD VALUE IF NOT EXISTS 'CONVERTED';`
- Em `goals`:
  - `ADD COLUMN IF NOT EXISTS "converted_group_id" UUID;`
  - `CREATE UNIQUE INDEX IF NOT EXISTS "goals_converted_group_id_key" ON "goals"("converted_group_id");`
  - `FOREIGN KEY ("converted_group_id") REFERENCES "groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;`
- Nota sobre PostgreSQL: `ALTER TYPE ... ADD VALUE` não pode rodar dentro de `BEGIN ... COMMIT` no mesmo bloco que utiliza o novo valor enum; estruturar `migration.sql` de forma segura (ou executar `ALTER TYPE` fora da transação e os demais DDL em seguida) mantendo registro idempotente em `_prisma_migrations`.
- Atualizar `schema.prisma`:
  - `enum GoalStatus`: adicionar `CONVERTED`.
  - `model Goal`: adicionar `convertedGroupId String? @unique @map("converted_group_id") @db.Uuid` e relação `convertedGroup Group? @relation("ConvertedGoalGroup", fields: [convertedGroupId], references: [id], onDelete: SetNull)`.
  - `model Group`: adicionar relação inversa `sourceGoal Goal? @relation("ConvertedGoalGroup")`.

## 2. Backend — Contratos e Fluxo Transacional
- **Rota:** `POST /api/v1/groups/from-goal` (em `groups.routes.ts`, com `authenticate` + `validateCsrf`).
- **Schema (`group.schemas.ts`):**
  - `createGroupFromGoalSchema` (`.strict()`):
    - `goalId`: `z.string().uuid()`
    - `name`: opcional (`2..80` chars)
    - `description`: opcional/nullable (`<= 255` chars)
    - `goal`: opcional/nullable (mesmo `moneyAmountSchema` com `.finite().positive().max(999_999_999_999.99)`)
    - `targetDate`: opcional/nullable (validação estrita de data civil/ISO-8601)
    - `inviteeIds`: `z.array(z.string().uuid()).max(50).optional()`
- **Regras em `GoalsService`:**
  - `updateGoal`: bloquear quando `existing.status === GoalStatus.CONVERTED` com `409 Conflict`.
  - `contribute`: já exige `goal.status === GoalStatus.ACTIVE` (logo já bloqueia `CONVERTED` com `409 Conflict`).
  - `toGoalSummaryDto`: expor `convertedGroupId`.
- **Regras em `GroupsService.createGroupFromGoal`:**
  1. Valida amigos em `inviteeIds` (descartando `ownerId` e deduplicando) via `FriendshipsService.areFriends` (`403` se algum não for amigo).
  2. Delega operação atômica para `groupRepository.createFromGoal(...)`:
     - Dentro de `prisma.$transaction`:
       a. Lê a meta por `(goalId, userId)` com lock ou atualização condicional; `404` se não encontrada.
       b. Valida status:
          - `CONVERTED` ou `convertedGroupId !== null` → `409 Conflict`.
          - `PAUSED` → `409 Conflict`.
          - `COMPLETED`: exige `params.goal !== undefined && params.goal !== null && params.goal > currentAmount` (e `> targetAmount` se `targetAmount !== null`); caso contrário `400 Validation Error`.
          - `ACTIVE`: se `params.goal !== undefined && params.goal !== null && currentAmount > 0 && params.goal <= currentAmount`, rejeita com `400 Validation Error` (evitando criar um grupo já estourado/inconsistente).
       c. Cria o `Group` (`amount = goal.currentAmount`, `goal = effectiveGoal`, `status = "ACTIVE"`) + `GroupMember` (`OWNER`/`ACCEPTED` + `inviteeIds` `MEMBER`/`PENDING`).
       d. Atualiza `goals` condicionalmente (`WHERE id = goalId AND user_id = userId AND status = currentStatus AND converted_group_id IS NULL`) para `status = "CONVERTED"`, `convertedGroupId = newGroup.id`. Se `count === 0`, lança `409 Conflict` e faz rollback da transação inteira (impedindo dupla conversão concorrente!).
       e. Busca todas as `goal_contributions` da meta ordenadas por `createdAt ASC, id ASC`.
          - Separa `CONTRIBUTION` primeiro e `REVERSAL` depois.
          - Gera mapa `oldId -> newId = randomUUID()`.
          - Remove as linhas de `goal_contributions` da meta (liberando os `transaction_id` únicos) — primeiro `REVERSAL`, depois `CONTRIBUTION` (ou `deleteMany({ where: { goalId } })`, já que a self-FK usa `ON DELETE CASCADE`).
          - Insere primeiro todas as linhas `CONTRIBUTION` em `group_contributions` com os novos IDs e os `transactionId` originais; em seguida insere todas as linhas `REVERSAL` com `transactionId: null` e `reversedContributionId = idMap.get(oldReversedId)`.
       f. Retorna o `GroupSummaryDto` criado (incluindo `totalIntegrants` e `currentUserRole: "OWNER"`).

## 3. Segurança e Integridade
- Nenhum débito é aplicado em `accounts.currentBalance` durante a conversão.
- Proteção anti-IDOR garantida por `where: { id: goalId, userId: ownerId }`.
- Proteção contra dupla conversão garantida por `UNIQUE (converted_group_id)` + `updateMany` condicional dentro de `$transaction`.
- Proteção contra falha de `UNIQUE (transaction_id)` garantida pela remoção atômica em `goal_contributions` antes da inserção em `group_contributions` dentro da mesma transação.
