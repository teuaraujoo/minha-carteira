# SDD — Módulo de transações recorrentes (`recurring-transactions`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### Enums e Tabela (`backend/prisma/schema.prisma`)

```prisma
enum RecurringFrequency {
  DAILY
  WEEKLY
  MONTHLY
  YEARLY
}

enum RecurringTransactionStatus {
  ACTIVE
  INACTIVE
}

model RecurringTransaction {
  id            String                     @id @default(uuid()) @db.Uuid
  userId        String                     @map("user_id") @db.Uuid
  accountId     String?                    @map("account_id") @db.Uuid
  categoryId    String?                    @map("category_id") @db.Uuid
  name          String                     @db.VarChar(80)
  description   String?                    @db.VarChar(500)
  amount        Decimal                    @db.Decimal(14, 2)
  type          TransactionType
  frequency     RecurringFrequency         @default(MONTHLY)
  interval      Int                        @default(1)
  startDate     DateTime                   @map("start_date") @db.Date
  endDate       DateTime?                  @map("end_date") @db.Date
  nextRunDate   DateTime                   @map("next_run_date") @db.Date
  status        RecurringTransactionStatus @default(ACTIVE)
  inactivatedAt DateTime?                  @map("inactivated_at")
  deletedAt     DateTime?                  @map("deleted_at")
  createdAt     DateTime                   @default(now()) @map("created_at")
  updatedAt     DateTime                   @updatedAt @map("updated_at")
  user          User                       @relation(fields: [userId], references: [id], onDelete: Cascade)
  account       Account?                   @relation(fields: [accountId], references: [id], onDelete: SetNull)
  category      Category?                  @relation(fields: [categoryId], references: [id], onDelete: SetNull)

  @@index([userId, deletedAt, status])
  @@index([userId, deletedAt, nextRunDate])
  @@index([userId, accountId, deletedAt])
  @@map("recurring_transactions")
}
```

### Índice parcial adicional na migration SQL

```sql
CREATE INDEX idx_recurring_transactions_due_active
ON recurring_transactions (next_run_date ASC, id ASC)
WHERE status = 'ACTIVE' AND deleted_at IS NULL;
```

---

## 2. Arquitetura do Backend (`backend/src/modules/recurring-transactions/`)

Seguindo exatamente a estrutura modular de `accounts` e `transactions`:

```text
backend/src/modules/recurring-transactions/
├── domain/
│   ├── entities/recurring-transaction.entity.ts
│   ├── enums/recurring-transaction.enums.ts
│   └── interfaces/
│       ├── recurring-transaction-repository.interface.ts
│       └── recurring-transaction.interfaces.ts
├── application/
│   ├── dto/recurring-transaction.dto.ts
│   ├── mappers/recurring-transaction.mapper.ts
│   └── services/recurring-transactions.service.ts
├── infrastructure/
│   └── repositories/prisma-recurring-transaction.repository.ts
├── presentation/
│   ├── controllers/recurring-transactions.controller.ts
│   ├── routes/recurring-transactions.routes.ts
│   └── schemas/recurring-transactions.schemas.ts
└── index.ts
```

### Contratos HTTP (`/api/v1/recurring-transactions`)

Todas as rotas exigem `authenticate` (`createAuthenticationMiddleware`), e mutações exigem `validateCsrf`.

1. **`GET /api/v1/recurring-transactions`**
   - Query params (`.strict()`):
     - Paginação global (`page`, `pageSize` via `pagination.ts`);
     - `status?: "ACTIVE" | "INACTIVE" | "ALL"` (quando omitido ou `"ALL"`, retorna todas as recorrências não excluídas — ativas e inativas — seguindo o padrão de `accounts`/`categories`);
     - `type?: "INCOME" | "EXPENSE"`;
     - `accountId?: uuid`;
     - `categoryId?: uuid`;
     - `frequency?: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"`;
     - `search?: string` (filtra `name` ou `description`, case-insensitive);
     - `sortBy?: "nextRunDate" | "amount" | "name" | "createdAt"` (padrão `"nextRunDate"`);
     - `sortOrder?: "asc" | "desc"` (padrão `"asc"`).
   - Resposta `200` (`sendSuccess` com `meta`):
     - `data`: `RecurringTransactionResponseDto[]` (sem `userId`, contendo `id`, `accountId`, `categoryId`, `name`, `description`, `amount`, `type`, `frequency`, `interval`, `startDate`, `endDate`, `nextRunDate`, `status`, `inactivatedAt`, `createdAt`, `updatedAt`);
     - `meta`: paginação (`page`, `pageSize`, `total`, `totalPages`) + resumo consolidado das regras não excluídas do usuário (`activeCount`, `inactiveCount`, `totalActiveIncome`, `totalActiveExpense`).

2. **`POST /api/v1/recurring-transactions`**
   - Body (`.strict()`):
     ```ts
     {
       accountId: string (uuid),
       categoryId?: string (uuid) | null,
       name: string (2..80),
       description?: string (0..500) | null,
       amount: number (> 0, <= 999_999_999_999.99),
       type: "INCOME" | "EXPENSE",
       frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY",
       interval?: number (int 1..365, default 1),
       startDate: string ("YYYY-MM-DD"),
       endDate?: string ("YYYY-MM-DD") | null
     }
     ```
   - Regras no serviço:
     - Valida que `accountId` pertence ao usuário e está `ACTIVE` (`AccountsService`);
     - Se `categoryId` informado, valida acesso (`isDefault` ou `userId`) e `status === "ACTIVE"` (`CategoriesService`);
     - Define `nextRunDate = startDate` e `status = "ACTIVE"`.
   - Resposta `201` (`sendCreated`).

3. **`GET /api/v1/recurring-transactions/:recurringId`**
   - Retorna `200` com `RecurringTransactionResponseDto` (ou `404` se inexistente, excluída ou de outro usuário).

4. **`PATCH /api/v1/recurring-transactions/:recurringId`**
   - Body (`.strict()`): todos os campos editáveis opcionais (`accountId`, `categoryId`, `name`, `description`, `amount`, `type`, `frequency`, `interval`, `startDate`, `endDate`, `nextRunDate?`), exigindo ao menos 1 campo para atualização.
   - Se `accountId` ou `categoryId` forem alterados, revalida conta/categoria ativa.
   - Se `startDate` for alterado e `nextRunDate` não for enviado explicitamente, atualiza `nextRunDate` caso o valor anterior estivesse igual ao `startDate` anterior (ou se o novo `startDate` for posterior ao `nextRunDate` atual).
   - Resposta `200`.

5. **`PATCH /api/v1/recurring-transactions/:recurringId/deactivate` e `.../reactivate`**
   - Desativa (`ACTIVE -> INACTIVE`, preenche `inactivatedAt`) ou reativa (`INACTIVE -> ACTIVE`, limpa `inactivatedAt`, exigindo conta vinculada `ACTIVE` e categoria vinculada `ACTIVE` quando presente).
   - Retorna `200`.

6. **`DELETE /api/v1/recurring-transactions/:recurringId`**
   - Executa `softDelete(now)` preenchendo `deletedAt`.
   - Retorna `204` (`sendNoContent`).

---

## 3. Arquitetura do Frontend (`frontend/`)

### Arquivos

- `frontend/services/recurring-transactions.service.ts` — DTOs e chamadas HTTP para `/api/v1/recurring-transactions`.
- `frontend/components/recurring-transactions/recurring-catalog.ts` — `RECURRENCE_PRESETS`, `RECURRING_STATUS_META`, `FREQUENCY_UNIT_LABELS`, `resolvePresetKey(frequency, interval)` e `formatRecurrenceCadence(frequency, interval)`.
- `frontend/components/recurring-transactions/recurring-transactions-grid.tsx` — grade responsiva exclusivamente em formato de cards em todas as larguras de tela (`1` coluna no mobile, `2` em `md` e `3` em `xl`), sem tabela desktop.
- `frontend/components/recurring-transactions/recurring-transaction-form-dialog.tsx` — modal de criação/edição com seleção de **Periodicidade por presets** (`Semanal`, `Quinzenal`, `Mensal`, `Bimestral`, `Trimestral`, `Semestral`, `Anual`, `Personalizada...`) e campos inline de intervalo + unidade quando `"Personalizada..."` estiver selecionada.
- `frontend/app/recurring-transactions/page.tsx` — página completa integrada ao `AppShell`.

### Comportamento do Seletor de Periodicidade no Formulário

```ts
export const RECURRENCE_PRESETS = [
  { key: "WEEKLY_1", label: "Semanal", frequency: "WEEKLY", interval: 1 },
  { key: "WEEKLY_2", label: "Quinzenal", frequency: "WEEKLY", interval: 2 },
  { key: "MONTHLY_1", label: "Mensal", frequency: "MONTHLY", interval: 1 },
  { key: "MONTHLY_2", label: "Bimestral", frequency: "MONTHLY", interval: 2 },
  { key: "MONTHLY_3", label: "Trimestral", frequency: "MONTHLY", interval: 3 },
  { key: "MONTHLY_6", label: "Semestral", frequency: "MONTHLY", interval: 6 },
  { key: "YEARLY_1", label: "Anual", frequency: "YEARLY", interval: 1 },
] as const;
```

- Ao escolher qualquer preset, o formulário atualiza automaticamente `frequency` e `interval` ocultando os campos personalizados.
- Ao escolher `"Personalizada..."`, exibe `"A cada [ interval ] [ dias | semanas | meses | anos ]"` no próprio modal, garantindo ergonomia mobile sem quebra de linha.
- Ao abrir em modo de edição, busca `${frequency}_${interval}` em `RECURRENCE_PRESETS`; se não encontrar correspondência, seleciona `"CUSTOM"` automaticamente e pré-preenche `interval` e `frequency`.
