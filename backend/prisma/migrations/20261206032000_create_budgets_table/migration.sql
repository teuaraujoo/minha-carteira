BEGIN;

-- CreateTable
CREATE TABLE "budgets" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "month" INTEGER NOT NULL,
  "limit_amount" DECIMAL(14, 2) NOT NULL,
  "notes" VARCHAR(300),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "budgets_year_range_check" CHECK ("year" >= 2000 AND "year" <= 2100),
  CONSTRAINT "budgets_month_range_check" CHECK ("month" >= 1 AND "month" <= 12),
  CONSTRAINT "budgets_limit_amount_positive_check" CHECK ("limit_amount" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "budgets_user_id_category_id_year_month_key" ON "budgets"("user_id", "category_id", "year", "month");
CREATE INDEX "budgets_user_id_year_month_idx" ON "budgets"("user_id", "year", "month");
CREATE INDEX "budgets_user_id_category_id_idx" ON "budgets"("user_id", "category_id");

-- AddForeignKey
ALTER TABLE "budgets"
ADD CONSTRAINT "budgets_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "budgets"
ADD CONSTRAINT "budgets_category_id_fkey"
FOREIGN KEY ("category_id") REFERENCES "categories"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- RegisterMigration
INSERT INTO "_prisma_migrations" (
  "id",
  "checksum",
  "finished_at",
  "migration_name",
  "logs",
  "rolled_back_at",
  "started_at",
  "applied_steps_count"
)
SELECT
  gen_random_uuid()::text,
  'manual_sql_20261206032000_create_budgets_table',
  NOW(),
  '20261206032000_create_budgets_table',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261206032000_create_budgets_table'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261206032000_create_budgets_table/down.sql).
