-- AlterEnum (executado fora da transação por compatibilidade com PostgreSQL)
ALTER TYPE "RecurringTransactionStatus" ADD VALUE IF NOT EXISTS 'CLOSED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'RECURRING_TRANSACTION_GENERATED';

BEGIN;

-- AlterTable: transactions
ALTER TABLE "transactions"
  ADD COLUMN IF NOT EXISTS "recurring_transaction_id" UUID,
  ADD COLUMN IF NOT EXISTS "recurrence_occurrence_date" DATE;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "uq_transactions_recurring_occurrence"
  ON "transactions"("recurring_transaction_id", "recurrence_occurrence_date");

CREATE INDEX IF NOT EXISTS "transactions_user_id_recurring_transaction_id_deleted_at_idx"
  ON "transactions"("user_id", "recurring_transaction_id", "deleted_at");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_recurring_transaction_id_fkey'
  ) THEN
    ALTER TABLE "transactions"
      ADD CONSTRAINT "transactions_recurring_transaction_id_fkey"
      FOREIGN KEY ("recurring_transaction_id") REFERENCES "recurring_transactions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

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
  'manual_sql_20261225120000_add_recurring_transaction_processing',
  NOW(),
  '20261225120000_add_recurring_transaction_processing',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261225120000_add_recurring_transaction_processing'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
