BEGIN;

-- DropForeignKey: admin_audit_logs
ALTER TABLE "admin_audit_logs"
  DROP CONSTRAINT IF EXISTS "admin_audit_logs_actor_user_id_fkey";

-- DropTable: admin_audit_logs
DROP TABLE IF EXISTS "admin_audit_logs";

-- DropForeignKey: operational_failures
ALTER TABLE "operational_failures"
  DROP CONSTRAINT IF EXISTS "operational_failures_resolved_by_user_id_fkey",
  DROP CONSTRAINT IF EXISTS "operational_failures_user_id_fkey";

-- DropTable: operational_failures
DROP TABLE IF EXISTS "operational_failures";

-- DropIndex & AlterTable: recurring_transactions
DROP INDEX IF EXISTS "idx_recurring_transactions_failing";

ALTER TABLE "recurring_transactions"
  DROP COLUMN IF EXISTS "consecutive_failures",
  DROP COLUMN IF EXISTS "last_error_message",
  DROP COLUMN IF EXISTS "last_error_at",
  DROP COLUMN IF EXISTS "last_processed_at";

-- DropIndex, DropForeignKey & AlterTable: users
DROP INDEX IF EXISTS "users_status_deactivated_by_type_inactivated_at_idx";

ALTER TABLE "users"
  DROP CONSTRAINT IF EXISTS "users_deactivated_by_user_id_fkey";

ALTER TABLE "users"
  DROP COLUMN IF EXISTS "deactivation_reason",
  DROP COLUMN IF EXISTS "deactivated_by_user_id",
  DROP COLUMN IF EXISTS "deactivated_by_type";

-- DropEnum
DROP TYPE IF EXISTS "AdminAuditAction";
DROP TYPE IF EXISTS "OperationalFailureSeverity";
DROP TYPE IF EXISTS "OperationalFailureSource";
DROP TYPE IF EXISTS "UserDeactivationSource";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261228120000_add_admin_module_and_observability';

COMMIT;
