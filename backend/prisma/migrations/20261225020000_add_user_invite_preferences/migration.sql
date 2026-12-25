BEGIN;

-- AlterTable: users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "allow_friend_requests" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allow_group_invites" BOOLEAN NOT NULL DEFAULT true;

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
  'manual_sql_20261225020000_add_user_invite_preferences',
  NOW(),
  '20261225020000_add_user_invite_preferences',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261225020000_add_user_invite_preferences'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
