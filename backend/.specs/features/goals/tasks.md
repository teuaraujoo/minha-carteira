# Plano de Implementação Backend — Metas Individuais (`goals`)

## Objetivo
Implementar o módulo `goals` (metas individuais com contribuições vinculadas a `accounts` e `transactions`) na branch `feat/goals`, seguindo a arquitetura modular do projeto e os contratos HTTP sob `/api/v1/goals`.

## Restrições globais
- Usar `Decimal @db.Decimal(14, 2)` para todos os campos monetários (`targetAmount`, `currentAmount`, `amount`).
- Reutilizar obrigatoriamente os contratos compartilhados em `backend/src/shared/` (`parsePagination`, `createPaginationMeta`, `sendSuccess`, `sendCreated`, `sendNoContent`, `AppError`, `ErrorCode`).
- Mensagens de erro, comentários de código e logs sempre em português brasileiro; identificadores de código em inglês.
- Toda migration deve conter `UP` (`migration.sql` com registro idempotente em `_prisma_migrations`) e `DOWN` (`down.sql`), além de atualizar os scripts de seed e reset quando aplicável.

---

## Task 1: Schema Prisma, Migration (UP/DOWN) e Seed/Reset

**Arquivos:**
- Modificar:
  - `backend/prisma/schema.prisma`
  - Scripts de seed/reset em `backend/prisma/scripts/` (se aplicável)
- Criar:
  - `backend/prisma/migrations/<timestamp>_add_goals/migration.sql`
  - `backend/prisma/migrations/<timestamp>_add_goals/down.sql`

**Passos:**
- [ ] Adicionar enum `GoalStatus` (`ACTIVE`, `PAUSED`, `COMPLETED`) e os models `Goal` e `GoalContribution` no `schema.prisma`, além das relações inversas em `User`, `Account` e `Transaction`.
- [ ] Criar `migration.sql` (`BEGIN; ... COMMIT;`) e `down.sql` para criação/reversão de enum, tabelas, chaves estrangeiras e índices.
- [ ] Atualizar scripts de seed/reset e rodar `yarn prisma generate` e `yarn prisma validate`.

**Pronto quando:**
- `yarn prisma validate` e `yarn prisma generate` executam sem erros.

**Commit sugerido:**
`feat(prisma): add goals schema, migration, and seed support`

---

## Task 2: Camada Domain e Application do módulo `goals`

**Arquivos:**
- Criar:
  - `backend/src/modules/goals/domain/enums/goal.enums.ts`
  - `backend/src/modules/goals/domain/entities/goal.entity.ts`
  - `backend/src/modules/goals/domain/entities/goal-contribution.entity.ts`
  - `backend/src/modules/goals/domain/interfaces/goal-repository.interface.ts`
  - `backend/src/modules/goals/domain/interfaces/goal-contribution-repository.interface.ts`
  - `backend/src/modules/goals/application/dto/goal.dto.ts`
  - `backend/src/modules/goals/application/services/goals.service.ts`

**Passos:**
- [ ] Implementar entidades `Goal` (com `getProgressPercentage()` e `getRemainingAmount()`) e `GoalContribution`.
- [ ] Definir interfaces de repositório e DTOs tipados (`GoalSummaryDto`, `GoalDetailDto`, `GoalContributionDto`, `GoalContributionsResponseDto`).
- [ ] Implementar `GoalsService` com CRUD, isolamento por `userId`, regras de conclusão automática, reabertura com `targetAmount > currentAmount`, edição de `targetAmount <= currentAmount` marcando `COMPLETED`, exclusão e registro de contribuições.

**Pronto quando:**
- Regras de domínio e serviço estão isoladas, tipadas e cobertas pelas interfaces de repositório.

**Commit sugerido:**
`feat(goals): add domain entities, interfaces, and goals service`

---

## Task 3: Camada Infrastructure, Presentation e App Wiring

**Arquivos:**
- Criar:
  - `backend/src/modules/goals/infrastructure/repositories/prisma-goal.repository.ts`
  - `backend/src/modules/goals/infrastructure/repositories/prisma-goal-contribution.repository.ts`
  - `backend/src/modules/goals/presentation/schemas/goal.schemas.ts`
  - `backend/src/modules/goals/presentation/controllers/goals.controller.ts`
  - `backend/src/modules/goals/presentation/routes/goals.routes.ts`
  - `backend/src/modules/goals/index.ts`
- Modificar:
  - `backend/src/app/compositon-root.ts`
  - `backend/src/app/app.ts`

**Passos:**
- [ ] Implementar repositórios Prisma, incluindo `recordContributionWithTransaction` atômico com conclusão automática quando `currentAmount >= targetAmount`.
- [ ] Implementar schemas Zod (com validação segura para centavos em `moneyAmountSchema`), controller e rotas `/api/v1/goals` com autenticação e CSRF.
- [ ] Conectar `goalsRouter` no `composition-root` e no `app.ts`.

**Pronto quando:**
- Endpoints `/api/v1/goals` estão montados e respeitam os contratos globais.

**Commit sugerido:**
`feat(goals): add prisma repositories, http routes, and app wiring`

---

## Task 4: Testes Unitários do Módulo `goals`

**Arquivos:**
- Criar:
  - `backend/test/modules/goals/goals.service.spec.ts`

**Passos:**
- [ ] Testar criação com e sem `targetAmount`/`color`/`icon`.
- [ ] Testar conclusão automática ao contribuir e atingir/ultrapassar `targetAmount`.
- [ ] Testar bloqueio de reabertura sem `targetAmount > currentAmount` quando meta já batida, e reabertura válida com novo objetivo maior.
- [ ] Testar edição de `targetAmount <= currentAmount` em meta não batida marcando `COMPLETED` imediatamente.
- [ ] Testar pausa, retomada, exclusão e isolamento por `userId`.

**Pronto quando:**
- `yarn tsx --test test/modules/goals/goals.service.spec.ts` passa com 100% dos cenários verdes.

**Commit sugerido:**
`test(goals): add unit tests for goals lifecycle and contributions`
