# Tasks — Módulo de transações recorrentes (`recurring-transactions`)

## 1. Banco de dados e Prisma (`backend/`)

- [x] Adicionar enums `RecurringFrequency` e `RecurringTransactionStatus` e model `RecurringTransaction` em `backend/prisma/schema.prisma` (com relações em `User`, `Account`, `Category`).
- [x] Gerar migration Prisma com os índices padrão e incluir o índice parcial `idx_recurring_transactions_due_active` (`WHERE status = 'ACTIVE' AND deleted_at IS NULL`).
- [x] Rodar `yarn prisma:validate` e `yarn prisma:generate` (`yarn prisma:apply` adiado para execução autorizada no ambiente de desenvolvimento).

## 2. Domínio e Aplicação (`backend/src/modules/recurring-transactions/`)

- [x] Criar `domain/enums/recurring-transaction.enums.ts` e `domain/interfaces/recurring-transaction.interfaces.ts`.
- [x] Criar entidade `RecurringTransaction` (`domain/entities/recurring-transaction.entity.ts`) com validação de `name`, `description`, `amount`, `type`, `frequency`, `interval`, datas civis (`startDate`, `endDate`, `nextRunDate`), `status` e `deletedAt`.
- [x] Definir interface `IRecurringTransactionRepository` em arquivo próprio (`domain/interfaces/recurring-transaction-repository.interface.ts`).
- [x] Criar DTOs, mapper e `RecurringTransactionsService` (`list`, `getById`, `create`, `update`, `deactivate`, `reactivate`, `delete`), integrando com `AccountsService` e `CategoriesService`.

## 3. Infraestrutura, HTTP e Testes (`backend/`)

- [x] Implementar `PrismaRecurringTransactionRepository` com suporte a paginação global, filtros e proteção anti-IDOR (`userId`, `deletedAt: null`).
- [x] Criar schemas Zod (`.strict()`), controller e rotas `/api/v1/recurring-transactions` com `authenticate` e `validateCsrf`, registrando em `backend/src/app/`.
- [x] Criar testes unitários de entidade/serviço e testes de rotas HTTP em `backend/test/recurring-transactions/`.
- [x] Incluir `recurring_transactions` em `backend/prisma/scripts/database-maintenance.ts` (`REQUIRED_TABLES` e `RESET_TABLES` antes de `categories` e `accounts`) e atualizar `backend/test/prisma/database-maintenance.test.ts`.
- [ ] *(Backlog / quando autorizado)* Atualizar `backend/prisma/scripts/data/demo-data.ts` e `seed.ts` caso queira popular recorrências de demonstração.

## 4. Frontend (`frontend/`)

- [x] Criar `frontend/services/recurring-transactions.service.ts`.
- [x] Criar `frontend/components/recurring-transactions/recurring-catalog.ts` com `RECURRENCE_PRESETS` e `formatRecurrenceCadence(frequency, interval)`.
- [x] Criar `frontend/components/recurring-transactions/recurring-transaction-form-dialog.tsx` (presets + opção `"Personalizada..."`, dica para dias `29–31`, validação Zod e layout responsivo mobile).
- [x] Criar `frontend/components/recurring-transactions/recurring-transactions-grid.tsx` (listagem exclusivamente em formato de cards em todas as larguras de tela) e integrar em `frontend/app/recurring-transactions/page.tsx` com filtros, métricas, edição, ativação/desativação e exclusão lógica com confirmação.

## 5. Verificação

- [x] Executar testes do módulo no backend (`yarn tsx --test test/recurring-transactions/*.test.ts test/accounts/*.test.ts test/categories/*.test.ts test/prisma/*.test.ts`).
- [x] Executar `yarn lint`, `yarn tsc --noEmit` e `yarn build` no frontend sem erros nem avisos.

---

## Backlog Futuro (Etapa 2 — Processamento Automático)

- [ ] Adicionar `recurringTransactionId` e `recurrenceOccurrenceDate` com `UNIQUE` na tabela `transactions`.
- [ ] Implementar função pura de cálculo da próxima ocorrência (`calculateNextRunDate`) preservando a âncora de `startDate` em meses curtos.
- [ ] Implementar caso de uso de varredura diária por keyset `(next_run_date, id)` + fila/workers em background para geração idempotente de transações `PENDING`.
