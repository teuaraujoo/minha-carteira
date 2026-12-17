# Plano de Implementação Backend — Amizades (`friendships`) e Grupos (`groups`)

## Objetivo
Implementar no backend os módulos `friendships` e `groups` (incluindo `group_members` e `group_contributions` integrados a `accounts` e `transactions`) na branch `feat/friendships-and-groups`, seguindo a arquitetura modular do projeto e os contratos HTTP sob `/api/v1`.

## Restrições globais
- Não criar `createdById` em `groups` (usar apenas `ownerId`).
- Não criar coluna `totalIntegrants` no banco (calcular via `COUNT` no contrato da API).
- Não criar tabela de histórico de alteração de `goal` (usar `updatedAt` do grupo).
- Usar `Decimal @db.Decimal(14, 2)` para todos os campos monetários.
- Mensagens de erro, comentários de código e logs sempre em português brasileiro; identificadores de código em inglês.
- Toda migration deve conter `UP` (`migration.sql` com `_prisma_migrations`) e `DOWN` (`down.sql`), além de atualizar os scripts de seed e reset.

## Pontos de atenção
- O índice único normalizado `LEAST/GREATEST` em `friendships` deve ser adicionado manualmente no SQL da migration (pois o Prisma schema não expressa índices funcionais diretamente).
- A operação de contribuição em grupo deve ser atômica (`prisma.$transaction`) para garantir consistência entre `accounts.current_balance`, `transactions`, `group_contributions` e `groups.amount`.

---

## Task 1: Schema Prisma, Migration (UP/DOWN) e Scripts de Seed/Reset

**Arquivos:**
- Modificar:
  - `backend/prisma/schema.prisma`
  - `backend/scripts/lib/staging.seed.ts`
  - `backend/scripts/lib/database.reset.ts`
- Criar:
  - `backend/prisma/migrations/<timestamp>_add_friendships_and_groups/migration.sql`
  - `backend/prisma/migrations/<timestamp>_add_friendships_and_groups/down.sql`

**Passos:**
- [ ] Adicionar enums `FriendshipStatus`, `GroupStatus`, `GroupMemberRole`, `GroupMemberStatus` e os models `Friendship`, `Group`, `GroupMember`, `GroupContribution` no `schema.prisma`, além das relações em `User`, `Account` e `Transaction`.
- [ ] Gerar/escrever `migration.sql` com `BEGIN; ... COMMIT;`, constraints `CHECK` e índice único `uq_friendships_normalized_pair`, mais `INSERT` idempotente em `_prisma_migrations`.
- [ ] Criar `down.sql` revertendo tabelas, índices, enums e o registro em `_prisma_migrations`.
- [ ] Atualizar `staging.seed.ts` e `database.reset.ts` para contemplar as novas tabelas e gerar o Prisma Client (`yarn prisma generate`).

**Pronto quando:**
- `yarn prisma generate` executa sem erros e o SQL de `migration.sql` e `down.sql` está validado.

**Commit sugerido:**
`feat(prisma): add friendships and groups schema, migration and seed updates`

---

## Task 2: Módulo `friendships` (Domain, Application, Infrastructure, Presentation)

**Arquivos:**
- Criar:
  - `backend/src/modules/friendships/domain/entities/friendship.entity.ts`
  - `backend/src/modules/friendships/domain/repositories/friendship.repository.interface.ts`
  - `backend/src/modules/friendships/application/dtos/friendship.dto.ts`
  - `backend/src/modules/friendships/application/services/friendships.service.ts`
  - `backend/src/modules/friendships/infrastructure/repositories/prisma-friendship.repository.ts`
  - `backend/src/modules/friendships/presentation/schemas/friendship.schemas.ts`
  - `backend/src/modules/friendships/presentation/controllers/friendships.controller.ts`
  - `backend/src/modules/friendships/presentation/routes/friendships.routes.ts`
  - `backend/src/modules/friendships/index.ts`

**Passos:**
- [ ] Definir entidade `Friendship`, interface `IFriendshipRepository` e método público `areFriends(userAId, userBId): Promise<boolean>` no `FriendshipsService`.
- [ ] Implementar busca de usuários, envio de solicitação (tratando pedido invertido `PENDING`), aceite, recusa, cancelamento/remoção e bloqueio.
- [ ] Criar schemas Zod, controller e rotas em `/api/v1/friendships` com autenticação e CSRF.

**Pronto quando:**
- Todas as rotas de `/api/v1/friendships` respondem no envelope `{ data, meta? }` com validações de duplicidade, auto-amizade e privacidade.

**Commit sugerido:**
`feat(friendships): implement friendships module with CRUD and bidirectional pair rules`

---

## Task 3: Módulo `groups` (Domain, Application, Infrastructure, Presentation)

**Arquivos:**
- Criar:
  - `backend/src/modules/groups/domain/entities/group.entity.ts`
  - `backend/src/modules/groups/domain/entities/group-member.entity.ts`
  - `backend/src/modules/groups/domain/entities/group-contribution.entity.ts`
  - `backend/src/modules/groups/domain/repositories/group.repository.interface.ts`
  - `backend/src/modules/groups/domain/repositories/group-member.repository.interface.ts`
  - `backend/src/modules/groups/domain/repositories/group-contribution.repository.interface.ts`
  - `backend/src/modules/groups/application/dtos/group.dto.ts`
  - `backend/src/modules/groups/application/services/groups.service.ts`
  - `backend/src/modules/groups/infrastructure/repositories/prisma-group.repository.ts`
  - `backend/src/modules/groups/infrastructure/repositories/prisma-group-member.repository.ts`
  - `backend/src/modules/groups/infrastructure/repositories/prisma-group-contribution.repository.ts`
  - `backend/src/modules/groups/presentation/schemas/group.schemas.ts`
  - `backend/src/modules/groups/presentation/controllers/groups.controller.ts`
  - `backend/src/modules/groups/presentation/routes/groups.routes.ts`
  - `backend/src/modules/groups/index.ts`
- Modificar:
  - `backend/src/app/compositon-root.ts`
  - `backend/src/app/app.ts`

**Passos:**
- [ ] Implementar CRUD de `groups` com `totalIntegrants` calculado via `COUNT`, progresso percentual e valor restante quando `goal` estiver definido.
- [ ] Implementar convites e gestão de membros (`group_members`) validando amizade `ACCEPTED` via `FriendshipsService` no momento do convite e permitindo reativação de registro existente `(groupId, userId)`.
- [ ] Implementar registro de contribuição (`POST /api/v1/groups/:groupId/contributions`) em transação atômica debitando `Account.currentBalance`, criando `Transaction`, salvando `GroupContribution` e somando em `Group.amount`.
- [ ] Implementar listagem de histórico e dados agregados para gráfico (`GET /api/v1/groups/:groupId/contributions`) e registrar os routers em `compositon-root.ts` e `app.ts`.

**Pronto quando:**
- Endpoints de `/api/v1/groups` e `/api/v1/friendships` estão integrados ao app e compilam sem erros de TypeScript.

**Commit sugerido:**
`feat(groups): implement groups, members and transactional contributions module`

---

## Task 4: Testes Unitários e de Integração (Backend)

**Arquivos:**
- Criar:
  - `backend/test/modules/friendships/friendships.service.spec.ts`
  - `backend/test/modules/groups/groups.service.spec.ts`

**Passos:**
- [ ] Cobrir regras de amizade: auto-amizade, par invertido, aceite automático em convite cruzado, cancelamento/remoção e privacidade.
- [ ] Cobrir regras de grupos: convite exigindo amizade `ACCEPTED`, permanência no grupo após desfazer amizade, cálculo de `totalIntegrants`, contribuição debitando conta + criando transação + atualizando saldo do grupo.

**Pronto quando:**
- Suíte de testes do backend passa integralmente.

**Commit sugerido:**
`test(friendships,groups): add unit and integration tests for friendships and groups`
