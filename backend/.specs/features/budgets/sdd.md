# SDD — Módulo de orçamentos por categoria (`budgets`)

## 1. Modelo de Dados (Prisma + PostgreSQL)

### Model `Budget` (`backend/prisma/schema.prisma`)

Adicionar relação `budgets Budget[]` nos models `User` e `Category`, e criar o model `Budget`:

```prisma
model Budget {
  id          String   @id @default(uuid()) @db.Uuid
  userId      String   @map("user_id") @db.Uuid
  categoryId  String   @map("category_id") @db.Uuid
  year        Int
  month       Int
  limitAmount Decimal  @map("limit_amount") @db.Decimal(14, 2)
  notes       String?  @db.VarChar(300)
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  category    Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)

  @@unique([userId, categoryId, year, month])
  @@index([userId, year, month])
  @@index([userId, categoryId])
  @@map("budgets")
}
```

### Constraints SQL na Migration (`create_budgets_table`)

```sql
CONSTRAINT "budgets_pkey" PRIMARY KEY ("id"),
CONSTRAINT "budgets_year_range_check" CHECK ("year" >= 2000 AND "year" <= 2100),
CONSTRAINT "budgets_month_range_check" CHECK ("month" >= 1 AND "month" <= 12),
CONSTRAINT "budgets_limit_amount_positive_check" CHECK ("limit_amount" > 0)
```

Índices e FKs:
- `CREATE UNIQUE INDEX "budgets_user_id_category_id_year_month_key" ON "budgets"("user_id", "category_id", "year", "month");`
- `CREATE INDEX "budgets_user_id_year_month_idx" ON "budgets"("user_id", "year", "month");`
- `CREATE INDEX "budgets_user_id_category_id_idx" ON "budgets"("user_id", "category_id");`
- `FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;`
- `FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;`
- Incluir `down.sql` correspondente no mesmo diretório da migration.

### Manutenção de banco (`backend/prisma/scripts/database-maintenance.ts`)

- Adicionar `"budgets"` a `REQUIRED_TABLES`;
- Adicionar `"budgets"` a `RESET_TABLES` **antes** de `"categories"` e `"users"`.

---

## 2. Arquitetura do Backend (`backend/src/modules/budgets/`)

Seguindo estritamente as convenções de `accounts`, `categories` e `transactions` (`kebab-case`, interface de repositório em arquivo próprio, entidade dedicada, reuso dos contratos globais de erro, paginação e logging):

```text
backend/src/modules/budgets/
├── domain/
│   ├── entities/budget.entity.ts
│   ├── enums/budget.enums.ts
│   └── interfaces/
│       ├── budget-repository.interface.ts
│       └── budget.interfaces.ts
├── application/
│   ├── dto/budget.dto.ts
│   ├── mappers/budget.mapper.ts
│   └── services/budgets.service.ts
├── infrastructure/
│   └── repositories/prisma-budget.repository.ts
├── presentation/
│   ├── controllers/budgets.controller.ts
│   ├── routes/budgets.routes.ts
│   └── schemas/budgets.schemas.ts
└── index.ts
```

### Constantes e Enums de Domínio

- `MIN_BUDGET_YEAR = 2000`
- `MAX_BUDGET_YEAR = 2100`
- `MIN_BUDGET_MONTH = 1`
- `MAX_BUDGET_MONTH = 12`
- `MAX_BUDGET_LIMIT_AMOUNT = 999_999_999_999.99`
- `MAX_BUDGET_NOTES_LENGTH = 300`
- `BUDGET_WARNING_THRESHOLD_PERCENT = 80`
- `BudgetAlertStatus`: `"ON_TRACK" | "WARNING" | "EXCEEDED"`
- `BudgetAlertStatusFilter`: `"ON_TRACK" | "WARNING" | "EXCEEDED" | "ALL"`
- `BudgetSortBy`: `"usagePercentage" | "limitAmount" | "spentAmount" | "categoryName" | "createdAt"`

### Função pura de cálculo de consumo (`calculateBudgetMetrics`)

```ts
export interface CalculatedBudgetMetrics {
  spentAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  usagePercentage: number;
  alertStatus: BudgetAlertStatus;
}
```

- `spentAmount`: soma das despesas `EXPENSE` + `CONFIRMED` (`deletedAt: null`) na categoria e mês, arredondada em 2 casas decimais (`roundCurrency`).
- `pendingAmount`: soma das despesas `EXPENSE` + `PENDING` (`deletedAt: null`) na categoria e mês, arredondada em 2 casas decimais.
- `remainingAmount`: `roundCurrency(limitAmount - spentAmount)`.
- `usagePercentage`: `Number(((spentAmount / limitAmount) * 100).toFixed(1))`.
- `alertStatus`:
  - `usagePercentage >= 100` → `BudgetAlertStatus.EXCEEDED`
  - `usagePercentage >= BUDGET_WARNING_THRESHOLD_PERCENT` → `BudgetAlertStatus.WARNING`
  - caso contrário → `BudgetAlertStatus.ON_TRACK`

### Logs Estruturados (`backend/src/shared/application/logging/app-logger.ts` e `log-sanitizer.ts`)

- Adicionar `"budgets"` em `LOG_MODULES`.
- Adicionar eventos:
  - `"budgets.created"`
  - `"budgets.copied"`
  - `"budgets.updated"`
  - `"budgets.deleted"`
- Adicionar `budgetId?: string` em `ApprovedLogContext` e em `CONTEXT_FIELDS` do `log-sanitizer.ts`.

---

## 3. Contratos HTTP (`/api/v1/budgets`)

Todas as rotas exigem `authenticate` (`createAuthenticationMiddleware`) e todas as mutações (`POST`, `PATCH`, `DELETE`) exigem `validateCsrf`.

### 3.1. `GET /api/v1/budgets`

- **Query params (`.strict()`):**
  - `page`, `pageSize` (via `parsePagination` global);
  - `year?: number` (`2000..2100`, padrão ano UTC/local atual; se enviado sem `month` ou `month` sem `year`, usa o atual para o ausente ou exige o par consistente);
  - `month?: number` (`1..12`, padrão mês atual);
  - `alertStatus?: "ON_TRACK" | "WARNING" | "EXCEEDED" | "ALL"` (padrão `"ALL"`);
  - `search?: string` (`<= 80` chars — filtra por nome da categoria ou `notes`, case-insensitive);
  - `sortBy?: "usagePercentage" | "limitAmount" | "spentAmount" | "categoryName" | "createdAt"` (padrão `"usagePercentage"`);
  - `sortOrder?: "asc" | "desc"` (padrão `"desc"` para `usagePercentage`, `limitAmount` e `spentAmount`; `"asc"` quando omitido e `sortBy = "categoryName"` — ou padrão explícito `"desc"`).
- **Resposta `200` (`sendSuccess` com `meta`):**
  - `data`: `BudgetResponseDto[]`:
    ```ts
    interface BudgetResponseDto {
      id: string;
      categoryId: string;
      category: {
        id: string;
        name: string;
        color: string | null;
        icon: string | null;
        status: "ACTIVE" | "INACTIVE";
        isDefault: boolean;
      };
      year: number;
      month: number;
      limitAmount: number;
      notes: string | null;
      spentAmount: number;
      pendingAmount: number;
      remainingAmount: number;
      usagePercentage: number;
      alertStatus: "ON_TRACK" | "WARNING" | "EXCEEDED";
      createdAt: string;
      updatedAt: string;
    }
    ```
  - `meta`:
    ```ts
    interface ListBudgetsMetaDto {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      year: number;
      month: number;
      totalLimit: number;
      totalSpent: number;
      totalPending: number;
      totalRemaining: number;
      overallPercentage: number;
      onTrackCount: number;
      warningCount: number;
      exceededCount: number;
    }
    ```
  - Os totais de `meta` refletem **todos os orçamentos do usuário na competência `(year, month)`** (independentemente dos filtros `alertStatus`/`search` ou da página atual), mantendo consistência com `accounts`, `categories` e `recurring-transactions`.

### 3.2. `POST /api/v1/budgets`

- **Body (`.strict()`):**
  ```ts
  {
    categoryId: string, // uuid
    year: number,       // int 2000..2100
    month: number,      // int 1..12
    limitAmount: number,// > 0, <= 999_999_999_999.99, máx 2 casas decimais
    notes?: string | null // trim, máx 300 chars
  }
  ```
- **Regras:**
  - Valida `categoryId` via `CategoriesService.getCategoryById`: categoria precisa existir, ser acessível pelo usuário e estar `ACTIVE` (caso inativa → `409 Conflict`: `"A categoria selecionada está inativa e não pode receber novos orçamentos."`);
  - Verifica unicidade `(userId, categoryId, year, month)` (duplicata ou `P2002` → `409 Conflict`: `"Já existe um orçamento cadastrado para esta categoria neste mês."`);
  - Retorna `201 Created` com `BudgetResponseDto` (já com `spentAmount`/`pendingAmount` calculados para a competência).

### 3.3. `POST /api/v1/budgets/copy-previous`

- **Body (`.strict()`):**
  ```ts
  {
    year: number,  // competência destino (2000..2100)
    month: number  // competência destino (1..12)
  }
  ```
- **Regras:**
  - Calcula competência anterior: `month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }` (valida se `previousYear >= MIN_BUDGET_YEAR`);
  - Busca todos os orçamentos do usuário na competência anterior;
  - Filtra apenas os cuja categoria vinculada esteja atualmente `ACTIVE`;
  - Ignora categorias que já possuem orçamento cadastrado na competência destino (sem sobrescrever);
  - Persiste os novos orçamentos (copiando `categoryId`, `limitAmount` e `notes`) de forma atômica;
  - Retorna `200 OK` com:
    ```ts
    {
      data: {
        sourceYear: number,
        sourceMonth: number,
        targetYear: number,
        targetMonth: number,
        copiedCount: number,
        skippedCount: number,
        items: BudgetResponseDto[]
      }
    }
    ```

### 3.4. `GET /api/v1/budgets/:budgetId`

- Retorna `200 OK` com `BudgetResponseDto` (ou `404 Not Found` se inexistente ou pertencente a outro usuário).

### 3.5. `PATCH /api/v1/budgets/:budgetId`

- **Body (`.strict()`):**
  ```ts
  {
    limitAmount?: number,
    notes?: string | null
  }
  ```
- Exige ao menos 1 campo (`limitAmount` ou `notes`). Qualquer tentativa de enviar `categoryId`, `year` ou `month` falha com `400 VALIDATION_ERROR` (`.strict()`).
- Retorna `200 OK` com `BudgetResponseDto` recalculado.

### 3.6. `DELETE /api/v1/budgets/:budgetId`

- Exclusão física do registro restrita a `{ id: budgetId, userId }`.
- Retorna `204 No Content` (ou `404 Not Found`).

---

## 4. Extensão no Módulo `categories`: Impacto da Exclusão

### `GET /api/v1/categories/:categoryId/deletion-impact`

- **Autenticação:** `authenticate` (sem CSRF por ser leitura `GET`).
- **Regras:**
  - Busca categoria acessível via `findAccessibleById(categoryId, userId)` → `404` se inexistente ou sem acesso;
  - Se `category.isDefault === true` → `403 Forbidden` (`"Categorias padrão do sistema não podem ser excluídas."`);
  - Executa contagens em paralelo no repositório:
    - `linkedTransactionsCount`: `transaction.count({ where: { categoryId, userId, deletedAt: null } })`;
    - `linkedBudgetsCount`: `budget.count({ where: { categoryId, userId } })` *(via delegate opcional)*;
    - `linkedActiveRecurringCount`: `recurringTransaction.count({ where: { categoryId, userId, deletedAt: null, status: "ACTIVE" } })` *(via delegate opcional, retornando `0` quando o delegate ainda não estiver presente no client Prisma)*.
- **Resposta `200 OK`:**
  ```ts
  {
    data: {
      categoryId: string,
      linkedTransactionsCount: number,
      linkedBudgetsCount: number,
      linkedActiveRecurringCount: number,
      canDelete: boolean // linkedTransactionsCount === 0
    }
  }
  ```

---

## 5. Registro no App e Composição

- Registrar `budgetsRouter` em `backend/src/app/app.ts` sob `/api/v1/budgets`;
- Instanciar `PrismaBudgetRepository`, `BudgetsService` e `createBudgetsRouter` em `backend/src/app/compositon-root.ts`;
- Em `PrismaBudgetRepository`, agrupar despesas da competência com uma única consulta `transaction.groupBy` (`by: ["categoryId", "status"]`, `_sum: { amount: true }`) para evitar N+1 queries ao listar múltiplos orçamentos no mês.
