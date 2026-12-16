BEGIN;

-- DropForeignKey
ALTER TABLE "recurring_transactions" DROP CONSTRAINT IF EXISTS "recurring_transactions_category_id_fkey";
ALTER TABLE "recurring_transactions" DROP CONSTRAINT IF EXISTS "recurring_transactions_account_id_fkey";
ALTER TABLE "recurring_transactions" DROP CONSTRAINT IF EXISTS "recurring_transactions_user_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "idx_recurring_transactions_due_active";
DROP INDEX IF EXISTS "recurring_transactions_user_id_account_id_deleted_at_idx";
DROP INDEX IF EXISTS "recurring_transactions_user_id_deleted_at_next_run_date_idx";
DROP INDEX IF EXISTS "recurring_transactions_user_id_deleted_at_status_idx";

-- DropTable
DROP TABLE IF EXISTS "recurring_transactions";

-- DropEnum
DROP TYPE IF EXISTS "RecurringTransactionStatus";
DROP TYPE IF EXISTS "RecurringFrequency";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261130011000_create_recurring_transactions_table';

COMMIT;
