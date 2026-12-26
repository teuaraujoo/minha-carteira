BEGIN;

-- DropForeignKey
ALTER TABLE "transactions"
  DROP CONSTRAINT IF EXISTS "transactions_recurring_transaction_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "transactions_user_id_recurring_transaction_id_deleted_at_idx";
DROP INDEX IF EXISTS "uq_transactions_recurring_occurrence";

-- AlterTable: transactions
ALTER TABLE "transactions"
  DROP COLUMN IF EXISTS "recurrence_occurrence_date",
  DROP COLUMN IF EXISTS "recurring_transaction_id";

-- Nota: PostgreSQL não suporta remover valores de ENUM diretamente sem recriar os tipos
-- "RecurringTransactionStatus" e "NotificationType".

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261225120000_add_recurring_transaction_processing';

COMMIT;
