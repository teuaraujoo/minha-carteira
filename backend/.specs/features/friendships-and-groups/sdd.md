# SDD — Módulos de Amizades (`friendships`) e Grupos (`groups`)

## 1. Arquitetura e Fronteiras Modulares

Seguindo o padrão do backend (`domain`, `application`, `infrastructure`, `presentation`) e a composição em `backend/src/app/compositon-root.ts` e `backend/src/app/app.ts`:

- **`src/modules/friendships/`**
  - `domain/`: `Friendship` entity, `FriendshipStatus`, `IFriendshipRepository` (em arquivo separado).
  - `application/`: `FriendshipsService`, DTOs de entrada/saída, mapper, contrato público `IFriendshipChecker` / método `areFriends(userAId, userBId)` para consumo pelo módulo `groups`.
  - `infrastructure/`: `PrismaFriendshipRepository`.
  - `presentation/`: schemas Zod, `FriendshipsController`, `friendships.routes.ts` montado em `/api/v1/friendships`.
- **`src/modules/groups/`**
  - `domain/`: `Group`, `GroupMember`, `GroupContribution` entities, enums e interfaces `IGroupRepository`, `IGroupMemberRepository`, `IGroupContributionRepository` (cada interface em seu arquivo).
  - `application/`: `GroupsService`, DTOs, mappers; consome `FriendshipsService` (contrato público de amizade), `AccountsService`/`Prisma` e `TransactionsService` (ou operação transacional coordenada via porta dedicada) para registrar a contribuição com integridade ACID.
  - `infrastructure/`: `PrismaGroupRepository`, `PrismaGroupMemberRepository`, `PrismaGroupContributionRepository`.
  - `presentation/`: schemas Zod, `GroupsController`, `groups.routes.ts` montado em `/api/v1/groups`.

> Domínio e aplicação não importam Express, Prisma ou Zod diretamente.

---

## 2. Modelagem Prisma (`backend/prisma/schema.prisma`)

### Enums

```prisma
enum FriendshipStatus {
  PENDING
  ACCEPTED
  DECLINED
  BLOCKED
}

enum GroupStatus {
  ACTIVE
  COMPLETED
  CANCELLED
}

enum GroupMemberRole {
  OWNER
  MEMBER
}

enum GroupMemberStatus {
  PENDING
  ACCEPTED
  DECLINED
  LEFT
  REMOVED
}
```

### Models

```prisma
model Friendship {
  id          String           @id @default(uuid()) @db.Uuid
  requesterId String           @map("requester_id") @db.Uuid
  addresseeId String           @map("addressee_id") @db.Uuid
  status      FriendshipStatus @default(PENDING)
  blockedById String?          @map("blocked_by_id") @db.Uuid
  acceptedAt  DateTime?        @map("accepted_at")
  createdAt   DateTime         @default(now()) @map("created_at")
  updatedAt   DateTime         @updatedAt @map("updated_at")

  requester User @relation("FriendshipRequester", fields: [requesterId], references: [id], onDelete: Cascade)
  addressee User @relation("FriendshipAddressee", fields: [addresseeId], references: [id], onDelete: Cascade)

  @@index([requesterId, status])
  @@index([addresseeId, status])
  @@map("friendships")
}

model Group {
  id          String      @id @default(uuid()) @db.Uuid
  ownerId     String      @map("owner_id") @db.Uuid
  name        String      @db.VarChar(80)
  description String?     @db.VarChar(255)
  goal        Decimal?    @db.Decimal(14, 2)
  amount      Decimal     @default(0) @db.Decimal(14, 2)
  targetDate  DateTime?   @map("target_date")
  status      GroupStatus @default(ACTIVE)
  createdAt   DateTime    @default(now()) @map("created_at")
  updatedAt   DateTime    @updatedAt @map("updated_at")

  owner         User                @relation("GroupOwner", fields: [ownerId], references: [id], onDelete: Cascade)
  members       GroupMember[]
  contributions GroupContribution[]

  @@index([ownerId, status])
  @@map("groups")
}

model GroupMember {
  id          String            @id @default(uuid()) @db.Uuid
  groupId     String            @map("group_id") @db.Uuid
  userId      String            @map("user_id") @db.Uuid
  invitedById String?           @map("invited_by_id") @db.Uuid
  role        GroupMemberRole   @default(MEMBER)
  status      GroupMemberStatus @default(PENDING)
  enteredAt   DateTime?         @map("entered_at")
  leftAt      DateTime?         @map("left_at")
  createdAt   DateTime          @default(now()) @map("created_at")
  updatedAt   DateTime          @updatedAt @map("updated_at")

  group     Group @relation(fields: [groupId], references: [id], onDelete: Cascade)
  user      User  @relation("GroupMemberUser", fields: [userId], references: [id], onDelete: Cascade)
  invitedBy User? @relation("GroupMemberInvitedBy", fields: [invitedById], references: [id], onDelete: SetNull)

  @@unique([groupId, userId])
  @@index([userId, status])
  @@index([groupId, status])
  @@map("group_members")
}

model GroupContribution {
  id            String   @id @default(uuid()) @db.Uuid
  groupId       String   @map("group_id") @db.Uuid
  userId        String   @map("user_id") @db.Uuid
  accountId     String   @map("account_id") @db.Uuid
  transactionId String   @unique @map("transaction_id") @db.Uuid
  amount        Decimal  @db.Decimal(14, 2)
  description   String?  @db.VarChar(160)
  contributedAt DateTime @default(now()) @map("contributed_at")
  createdAt     DateTime @default(now()) @map("created_at")

  group       Group       @relation(fields: [groupId], references: [id], onDelete: Cascade)
  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  account     Account     @relation(fields: [accountId], references: [id], onDelete: Restrict)
  transaction Transaction @relation(fields: [transactionId], references: [id], onDelete: Restrict)

  @@index([groupId, contributedAt])
  @@index([userId, contributedAt])
  @@map("group_contributions")
}
```

### Constraints SQL adicionais obrigatórias na Migration

1. Em `friendships`:
   - `ALTER TABLE "friendships" ADD CONSTRAINT "chk_friendships_no_self" CHECK ("requester_id" <> "addressee_id");`
   - `CREATE UNIQUE INDEX "uq_friendships_normalized_pair" ON "friendships" (LEAST("requester_id", "addressee_id"), GREATEST("requester_id", "addressee_id"));`
2. Em `groups`:
   - `ALTER TABLE "groups" ADD CONSTRAINT "chk_groups_goal_positive" CHECK ("goal" IS NULL OR "goal" > 0);`
   - `ALTER TABLE "groups" ADD CONSTRAINT "chk_groups_amount_non_negative" CHECK ("amount" >= 0);`
3. Em `group_contributions`:
   - `ALTER TABLE "group_contributions" ADD CONSTRAINT "chk_group_contributions_amount_positive" CHECK ("amount" > 0);`
4. Seguir regra obrigatória de `backend/.specs/README.md`: `BEGIN; ... COMMIT;` + `INSERT` idempotente em `_prisma_migrations` no `migration.sql` e `down.sql` completo na mesma pasta.

---

## 3. Contratos HTTP (`/api/v1`)

Todas as rotas exigem `createAuthenticationMiddleware` e mutações exigem `createCsrfValidationMiddleware`. Envelope padrão `{ data, meta? }` e paginação global (`page`, `pageSize`).

### 3.1. Rotas de Amizades (`/api/v1/friendships`)

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/v1/friendships/users/search?q=...` | Busca usuários ativos por `username` ou `name` (exclui o próprio usuário e indica status de amizade atual, se houver). |
| `GET` | `/api/v1/friendships` | Lista amizades `ACCEPTED` do usuário autenticado (paginado). |
| `GET` | `/api/v1/friendships/requests/received` | Lista solicitações `PENDING` recebidas (`addresseeId = userId`). |
| `GET` | `/api/v1/friendships/requests/sent` | Lista solicitações `PENDING` enviadas (`requesterId = userId`). |
| `POST` | `/api/v1/friendships` | Envia solicitação (`{ addresseeId }`). Se já existir `PENDING` invertido (`B -> A`), aceita automaticamente ou retorna status atualizado. |
| `PATCH` | `/api/v1/friendships/:friendshipId/accept` | Aceita solicitação (`addresseeId === userId` e `status === PENDING`). |
| `PATCH` | `/api/v1/friendships/:friendshipId/decline` | Recusa solicitação (`addresseeId === userId` e `status === PENDING`). |
| `DELETE` | `/api/v1/friendships/:friendshipId` | Cancela solicitação enviada (`PENDING` pelo `requesterId`) ou desfaz amizade (`ACCEPTED` por qualquer um dos dois). |
| `PATCH` | `/api/v1/friendships/:friendshipId/block` | Bloqueia usuário (`status = BLOCKED`, `blockedById = userId`). |

### 3.2. Rotas de Grupos (`/api/v1/groups`)

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/v1/groups` | Cria grupo (`name`, `description?`, `goal?`, `targetDate?`, `inviteeIds?`). Cria `Group` + `GroupMember` (`OWNER`, `ACCEPTED`) + convites `PENDING` para `inviteeIds` (validando amizade `ACCEPTED`). |
| `GET` | `/api/v1/groups` | Lista grupos em que o usuário tem `status = ACCEPTED` (inclui `totalIntegrants` calculado, `progressPercentage`, `remainingAmount`). |
| `GET` | `/api/v1/groups/invites` | Lista convites de grupo pendentes recebidos pelo usuário (`GroupMember.status = PENDING`). |
| `GET` | `/api/v1/groups/:groupId` | Detalhes do grupo (somente membros `ACCEPTED`): dados do grupo, `totalIntegrants`, membros com total contribuído por participante e resumo. |
| `PATCH` | `/api/v1/groups/:groupId` | Atualiza `name`, `description`, `goal`, `targetDate`, `status` (somente `OWNER`). Atualiza `updatedAt`. |
| `POST` | `/api/v1/groups/:groupId/invites` | Convida amigo (`{ userId }`). Valida se quem convida é membro `ACCEPTED` (ou `OWNER`) e se há amizade `ACCEPTED` entre ambos. |
| `PATCH` | `/api/v1/groups/:groupId/invites/accept` | Usuário convidado aceita o convite (`PENDING` -> `ACCEPTED`, preenche `enteredAt`). |
| `PATCH` | `/api/v1/groups/:groupId/invites/decline` | Usuário convidado recusa o convite (`PENDING` -> `DECLINED`). |
| `PATCH` | `/api/v1/groups/:groupId/leave` | Membro sai do grupo (`ACCEPTED` -> `LEFT`, preenche `leftAt`). `OWNER` não pode sair sem transferir/encerrar. |
| `DELETE` | `/api/v1/groups/:groupId/members/:memberId` | `OWNER` remove um participante (`REMOVED`, preenche `leftAt`). |
| `POST` | `/api/v1/groups/:groupId/contributions` | Registra contribuição (`{ accountId, amount, description?, contributedAt? }`) por membro `ACCEPTED` em grupo `ACTIVE`. |
| `GET` | `/api/v1/groups/:groupId/contributions` | Lista histórico de contribuições (paginado) + série agregada por data/participante para gráfico/mapa do grupo. |

---

## 4. Fluxo Principal — Registro de Contribuição (`POST /api/v1/groups/:groupId/contributions`)

1. **Entrada e validação (Controller + Zod):**
   - Extrai `userId` do token autenticado, `groupId` dos params e `{ accountId, amount, description, contributedAt }` do body (`amount > 0`, máximo 2 casas decimais).
2. **Validação de domínio (`GroupsService`):**
   - Verifica se o grupo existe e está `ACTIVE` (`404` / `409`).
   - Verifica se `userId` é membro `ACCEPTED` do grupo (`403` / `404`).
   - Verifica se `accountId` pertence ao `userId` e está `ACTIVE` (`404` / `409`).
3. **Persistência transacional (`prisma.$transaction`):**
   - Debita `amount` de `accounts.current_balance` (`WHERE id = accountId AND user_id = userId AND status = 'ACTIVE'`).
   - Cria registro em `transactions` (`userId`, `accountId`, `amount`, `type = EXPENSE`, `status = CONFIRMED`, `description = description ?? "Contribuição para grupo: <nome>"`, `transactionDate = contributedAt ?? now()`).
   - Cria registro em `group_contributions` com `groupId`, `userId`, `accountId`, `transactionId`, `amount`, `description`, `contributedAt`.
   - Atualiza `groups.amount = groups.amount + amount` e `updatedAt`.
4. **Resposta (`201 Created`):**
   - Retorna a contribuição criada, o `transactionId` gerado e o resumo atualizado do grupo (`amount`, `goal`, `progressPercentage`, `remainingAmount`).
