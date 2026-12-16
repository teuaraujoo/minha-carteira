BEGIN;

-- CreateEnum
CREATE TYPE "RecurringFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "RecurringTransactionStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "recurring_transactions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID,
  "category_id" UUID,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(500),
  "amount" DECIMAL(14, 2) NOT NULL,
  "type" "TransactionType" NOT NULL,
  "frequency" "RecurringFrequency" NOT NULL DEFAULT 'MONTHLY',
  "interval" INTEGER NOT NULL DEFAULT 1,
  "start_date" DATE NOT NULL,
  "end_date" DATE,
  "next_run_date" DATE NOT NULL,
  "status" "RecurringTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
  "inactivated_at" TIMESTAMP(3),
  "deleted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "recurring_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recurring_transactions_amount_positive_check" CHECK ("amount" > 0),
  CONSTRAINT "recurring_transactions_interval_range_check" CHECK ("interval" >= 1 AND "interval" <= 365),
  CONSTRAINT "recurring_transactions_name_not_blank_check" CHECK (char_length(btrim("name")) >= 2),
  CONSTRAINT "recurring_transactions_end_date_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date"),
  CONSTRAINT "recurring_transactions_next_run_date_after_start_check" CHECK ("next_run_date" >= "start_date"),
  CONSTRAINT "recurring_transactions_next_run_date_before_end_check" CHECK ("end_date" IS NULL OR "next_run_date" <= "end_date")
);

-- CreateIndex
CREATE INDEX "recurring_transactions_user_id_deleted_at_status_idx" ON "recurring_transactions"("user_id", "deleted_at", "status");
CREATE INDEX "recurring_transactions_user_id_deleted_at_next_run_date_idx" ON "recurring_transactions"("user_id", "deleted_at", "next_run_date");
CREATE INDEX "recurring_transactions_user_id_account_id_deleted_at_idx" ON "recurring_transactions"("user_id", "account_id", "deleted_at");

-- Índice parcial para varredura futura em lote de recorrências ativas vencidas (Etapa 2).
CREATE INDEX "idx_recurring_transactions_due_active"
ON "recurring_transactions" ("next_run_date" ASC, "id" ASC)
WHERE "status" = 'ACTIVE' AND "deleted_at" IS NULL;

-- AddForeignKey
ALTER TABLE "recurring_transactions"
ADD CONSTRAINT "recurring_transactions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "recurring_transactions"
ADD CONSTRAINT "recurring_transactions_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "recurring_transactions"
ADD CONSTRAINT "recurring_transactions_category_id_fkey"
FOREIGN KEY ("category_id") REFERENCES "categories"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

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
  'manual_sql_20261130011000_create_recurring_transactions_table',
  NOW(),
  '20261130011000_create_recurring_transactions_table',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261130011000_create_recurring_transactions_table'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261130011000_create_recurring_transactions_table/down.sql).
