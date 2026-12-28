BEGIN;

-- CreateEnum: UserDeactivationSource
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UserDeactivationSource') THEN
    CREATE TYPE "UserDeactivationSource" AS ENUM ('SELF', 'ADMIN');
  END IF;
END
$$;

-- CreateEnum: OperationalFailureSource
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OperationalFailureSource') THEN
    CREATE TYPE "OperationalFailureSource" AS ENUM (
      'EMAIL',
      'NOTIFICATION',
      'RECURRING_PROCESSING',
      'ACCOUNT_PURGE'
    );
  END IF;
END
$$;

-- CreateEnum: OperationalFailureSeverity
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OperationalFailureSeverity') THEN
    CREATE TYPE "OperationalFailureSeverity" AS ENUM ('WARNING', 'ERROR');
  END IF;
END
$$;

-- CreateEnum: AdminAuditAction
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AdminAuditAction') THEN
    CREATE TYPE "AdminAuditAction" AS ENUM (
      'USER_DEACTIVATED',
      'USER_REACTIVATED',
      'USER_SESSIONS_REVOKED',
      'USER_CAPABILITIES_UPDATED',
      'SYSTEM_SETTING_UPDATED',
      'INVITE_CREATED',
      'INVITE_RESENT',
      'INVITE_REVOKED',
      'FAILURE_RESOLVED',
      'FAILURE_REOPENED',
      'JOB_RECURRING_TRIGGERED',
      'JOB_PURGE_TRIGGERED',
      'DEFAULT_CATEGORY_CREATED',
      'DEFAULT_CATEGORY_UPDATED',
      'DEFAULT_CATEGORY_STATUS_CHANGED'
    );
  END IF;
END
$$;

-- AlterTable: users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "deactivated_by_type" "UserDeactivationSource",
  ADD COLUMN IF NOT EXISTS "deactivated_by_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "deactivation_reason" VARCHAR(300);

-- AddForeignKey: users.deactivated_by_user_id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_deactivated_by_user_id_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_deactivated_by_user_id_fkey"
      FOREIGN KEY ("deactivated_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

-- CreateIndex: users
CREATE INDEX IF NOT EXISTS "users_status_deactivated_by_type_inactivated_at_idx"
  ON "users"("status", "deactivated_by_type", "inactivated_at");

-- Backfill seguro de contas já inativas para preservar compatibilidade com expurgo
UPDATE "users"
SET "deactivated_by_type" = 'SELF'
WHERE "status" = 'INACTIVE'
  AND "deactivated_by_type" IS NULL;

-- AlterTable: recurring_transactions
ALTER TABLE "recurring_transactions"
  ADD COLUMN IF NOT EXISTS "last_processed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_error_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_error_message" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "consecutive_failures" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex (parcial): recurring_transactions failing health
CREATE INDEX IF NOT EXISTS "idx_recurring_transactions_failing"
  ON "recurring_transactions"("last_error_at" DESC, "id")
  WHERE "last_error_at" IS NOT NULL AND "deleted_at" IS NULL;

-- CreateTable: operational_failures
CREATE TABLE IF NOT EXISTS "operational_failures" (
  "id" UUID NOT NULL,
  "source" "OperationalFailureSource" NOT NULL,
  "severity" "OperationalFailureSeverity" NOT NULL DEFAULT 'ERROR',
  "operation" VARCHAR(80) NOT NULL,
  "user_id" UUID,
  "entity_type" VARCHAR(50),
  "entity_id" UUID,
  "error_code" VARCHAR(80),
  "error_message" VARCHAR(500) NOT NULL,
  "metadata" JSONB,
  "resolved_at" TIMESTAMP(3),
  "resolved_by_user_id" UUID,
  "resolution_note" VARCHAR(300),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "operational_failures_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "operational_failures_resolved_at_created_at_idx"
  ON "operational_failures"("resolved_at", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "operational_failures_source_resolved_at_created_at_idx"
  ON "operational_failures"("source", "resolved_at", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "operational_failures_user_id_created_at_idx"
  ON "operational_failures"("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "operational_failures_entity_type_entity_id_idx"
  ON "operational_failures"("entity_type", "entity_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'operational_failures_user_id_fkey'
  ) THEN
    ALTER TABLE "operational_failures"
      ADD CONSTRAINT "operational_failures_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'operational_failures_resolved_by_user_id_fkey'
  ) THEN
    ALTER TABLE "operational_failures"
      ADD CONSTRAINT "operational_failures_resolved_by_user_id_fkey"
      FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

-- CreateTable: admin_audit_logs
CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "id" UUID NOT NULL,
  "actor_user_id" UUID,
  "action" "AdminAuditAction" NOT NULL,
  "target_type" VARCHAR(50) NOT NULL,
  "target_id" VARCHAR(100),
  "reason" VARCHAR(300),
  "metadata" JSONB,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_created_at_idx"
  ON "admin_audit_logs"("created_at" DESC);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_actor_user_id_created_at_idx"
  ON "admin_audit_logs"("actor_user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_action_created_at_idx"
  ON "admin_audit_logs"("action", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "admin_audit_logs_target_type_target_id_idx"
  ON "admin_audit_logs"("target_type", "target_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'admin_audit_logs_actor_user_id_fkey'
  ) THEN
    ALTER TABLE "admin_audit_logs"
      ADD CONSTRAINT "admin_audit_logs_actor_user_id_fkey"
      FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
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
  'manual_sql_20261228120000_add_admin_module_and_observability',
  NOW(),
  '20261228120000_add_admin_module_and_observability',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261228120000_add_admin_module_and_observability'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
