BEGIN;

-- CreateEnum: NotificationCategory
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'NotificationCategory') THEN
    CREATE TYPE "NotificationCategory" AS ENUM ('SOCIAL', 'GOALS_GROUPS', 'FINANCE', 'SECURITY');
  END IF;
END
$$;

-- CreateEnum: NotificationType
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'NotificationType') THEN
    CREATE TYPE "NotificationType" AS ENUM (
      'FRIEND_REQUEST_RECEIVED',
      'FRIEND_REQUEST_ACCEPTED',
      'GROUP_INVITE_RECEIVED',
      'GROUP_CONTRIBUTION_RECEIVED',
      'GOAL_DEADLINE_APPROACHING',
      'GROUP_DEADLINE_APPROACHING',
      'GOAL_COMPLETED',
      'CONTRIBUTION_REVERSED',
      'BUDGET_WARNING_80',
      'BUDGET_EXCEEDED_100',
      'TRANSACTION_PENDING_DUE',
      'PASSWORD_CHANGED'
    );
  END IF;
END
$$;

-- CreateTable: notifications
CREATE TABLE IF NOT EXISTS "notifications" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "category" "NotificationCategory" NOT NULL,
  "type" "NotificationType" NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "message" VARCHAR(400) NOT NULL,
  "action_url" VARCHAR(255),
  "action_type" VARCHAR(40),
  "action_entity_id" UUID,
  "action_resolved" BOOLEAN NOT NULL DEFAULT false,
  "metadata" JSONB,
  "dedupe_key" VARCHAR(160),
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_user_id_dedupe_key_key"
  ON "notifications"("user_id", "dedupe_key");
CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at_idx"
  ON "notifications"("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "notifications_user_id_read_at_idx"
  ON "notifications"("user_id", "read_at");
CREATE INDEX IF NOT EXISTS "notifications_user_id_action_type_action_entity_id_idx"
  ON "notifications"("user_id", "action_type", "action_entity_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_user_id_fkey'
  ) THEN
    ALTER TABLE "notifications"
      ADD CONSTRAINT "notifications_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

-- CreateTable: notification_preferences
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "user_id" UUID NOT NULL,
  "social_enabled" BOOLEAN NOT NULL DEFAULT true,
  "goals_groups_enabled" BOOLEAN NOT NULL DEFAULT true,
  "finance_enabled" BOOLEAN NOT NULL DEFAULT true,
  "security_enabled" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notification_preferences_user_id_fkey'
  ) THEN
    ALTER TABLE "notification_preferences"
      ADD CONSTRAINT "notification_preferences_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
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
  'manual_sql_20261224200000_add_notifications_and_preferences',
  NOW(),
  '20261224200000_add_notifications_and_preferences',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261224200000_add_notifications_and_preferences'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
