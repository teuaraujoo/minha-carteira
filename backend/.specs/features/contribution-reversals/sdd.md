# SDD — Estorno de Contribuições (Metas e Grupos) + Datas Estritas em Metas

## 1. Modelo de Dados e Migration
Criar migration `backend/prisma/migrations/20261216220000_add_contribution_reversal_kind/{migration.sql,down.sql}` (seguindo o padrão idempotente do projeto com registro em `_prisma_migrations`):

```prisma
enum ContributionKind {
  CONTRIBUTION
  REVERSAL
}
```

Em `model GoalContribution` e `model GroupContribution`:
- `kind ContributionKind @default(CONTRIBUTION)`
- `transactionId String? @unique @map("transaction_id") @db.Uuid`
- `reversedContributionId String? @unique @map("reversed_contribution_id") @db.Uuid`
- Relação opcional `transaction Transaction? @relation(fields: [transactionId], references: [id], onDelete: Restrict)`
- Constraint CHECK no PostgreSQL garantindo consistência:
  - `(kind = 'CONTRIBUTION' AND transaction_id IS NOT NULL AND reversed_contribution_id IS NULL) OR (kind = 'REVERSAL' AND transaction_id IS NULL AND reversed_contribution_id IS NOT NULL)`
- FK auto-referenciada opcional em `reversed_contribution_id` → `id` com `ON DELETE SET NULL`.

> `database-maintenance.ts` não precisa de novas tabelas (todas as 15 tabelas já estão registradas).

## 2. Módulo `transactions`
- **Rota:** `GET /api/v1/transactions/:transactionId/deletion-impact` registrada **antes** de `GET /:transactionId` em `transactions.routes.ts` (mesma proteção `authenticate`).
- **DTO (`transaction.dto.ts`):**
  ```ts
  export type LinkedContributionTargetType = "GOAL" | "GROUP";

  export interface LinkedContributionImpactDto {
    targetType: LinkedContributionTargetType;
    contributionId: string;
    targetId: string;
    targetName: string;
    targetStatus: string;
    amount: number;
    alreadyReversed: boolean;
    goalRemainsCompleted: boolean;
  }

  export interface TransactionDeletionImpactDto {
    transactionId: string;
    hasLinkedContribution: boolean;
    canDelete: boolean;
    blockReason: string | null;
    linkedContribution: LinkedContributionImpactDto | null;
  }
  ```
- **Repositório (`PrismaTransactionRepository`):**
  - Manter `goalContribution`, `groupContribution`, `goal`, `group` **opcionais** em `PrismaTransactionClient` / `PrismaTransactionScope` (com guardas `if (this.prisma.goalContribution)` / `if (tx.goalContribution)`) para não quebrar mocks dos testes legados de transações!
  - `findDeletionImpact(transactionId, userId)`: busca a transação não deletada e consulta `goalContribution` (com `goal` + se já existe `REVERSAL` para `reversedContributionId`) e `groupContribution` (com `group` + se já existe `REVERSAL`).
  - `softDelete(transaction)`:
    1. Executa `tx.transaction.updateMany` (condicional em `id`, `userId`, `deletedAt: null`, `status`) primeiro ou dentro da mesma transação; se `count === 0`, retorna `false`.
    2. Se houver `goalContribution` (`kind === "CONTRIBUTION"`) sem reversal existente:
       - Cria linha `REVERSAL` em `goal_contributions` (`id: randomUUID()`, `kind: "REVERSAL"`, `transactionId: null`, `reversedContributionId: goalContribution.id`, `amount: goalContribution.amount`, `description: "Estorno de contribuição (transação excluída)"`, `contributedAt: transaction.deletedAt`).
       - Atualiza `goals.current_amount` com piso `0` (ex.: buscando `goal.currentAmount` e gravando `Math.max(0, Number((currentAmount - amount).toFixed(2)))` ou SQL parametrizado `Prisma.sql` `SET current_amount = GREATEST(current_amount - ${amount}, 0)`), **sem tocar** em `status` ou `completed_at`.
    3. Se houver `groupContribution` (`kind === "CONTRIBUTION"`) sem reversal existente:
       - Busca o grupo (`tx.group.findUnique`). Se `group.status !== "ACTIVE"`, lança `AppError(409, ErrorCode.CONFLICT, "Não é possível excluir uma transação vinculada a um grupo já encerrado.")`, provocando rollback automático da `$transaction` (nem a transação nem o saldo da conta são alterados!).
       - Cria linha `REVERSAL` em `group_contributions` (`id: randomUUID()`, `kind: "REVERSAL"`, `transactionId: null`, `reversedContributionId: groupContribution.id`, `amount: groupContribution.amount`, `description: "Estorno de contribuição (transação excluída)"`, `contributedAt: transaction.deletedAt`).
       - Atualiza `groups.amount` com piso `0` (condicionalmente em `status: "ACTIVE"`), **sem tocar** em `groups.status` nem `group_members`.
    4. Estorna `Account.currentBalance` se `CONFIRMED`.
- **Log (`app-logger.ts`):** nenhum dado financeiro sensível nos logs; manter evento `"transactions.deleted"` existente (opcionalmente adicionando `contributionReversalTarget?: "GOAL" | "GROUP"` se necessário, ou apenas `operation`).

## 3. Módulos `goals` e `groups`
- Adicionar `ContributionKind` (`CONTRIBUTION`, `REVERSAL`) nas entidades `GoalContribution` e `GroupContribution` (default `"CONTRIBUTION"` para compatibilidade retroativa), com `transactionId: string | null`.
- Atualizar `toContributionDto` em `goals.service.ts` e `groups.service.ts` para incluir `kind` e `transactionId: string | null`.
- Atualizar `getSeriesByGoal` e `getSeriesByGroup`:
  - `const signedAmount = row.kind === "REVERSAL" ? -Number(row.amount) : Number(row.amount);`
  - `runningTotal = Math.max(0, Math.round((runningTotal + roundedDay) * 100) / 100);`
  - Garantir `select: { amount: true, kind: true, contributedAt: true }` nas queries de série.

## 4. Validação estrita de datas (`goal.schemas.ts`)
- Criar helper `strictDateSchema` (aceita `YYYY-MM-DD` verificando calendário real via ano/mês/dia UTC, ou ISO-8601 completo `YYYY-MM-DDTHH:mm:ss(.sss)?(Z|[+-]HH:mm)` com ano entre `1900` e `2100`), rejeitando booleanos, números e datas fora do calendário.
- Aplicar em `createGoalSchema.targetDate`, `updateGoalSchema.targetDate` e `createGoalContributionSchema.contributedAt`.

## 5. Organização de Commits (obrigatório)
Para atender ao pedido explícito do usuário de **commits separados por correção**:
1. `docs(specs): add contribution reversals and goals validation specs`
2. `feat(transactions): add deletion impact check and atomic contribution reversals for goals and groups` (inclui migration, `transactions`, `goals`, `groups` backend + frontend de `/transactions`, `/goals/[goalId]` e `/groups/[groupId]`)
3. `fix(goals): enforce strict ISO/civil date validation in goal schemas` (Ponto 5)
4. `fix(frontend): encode goalId in goalsService and validate UUID on goal detail page` (Ponto 6)
