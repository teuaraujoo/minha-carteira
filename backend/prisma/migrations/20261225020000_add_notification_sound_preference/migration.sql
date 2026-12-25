BEGIN;

-- AlterTable
ALTER TABLE "notification_preferences"
ADD COLUMN "sound_enabled" BOOLEAN NOT NULL DEFAULT true;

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
  'manual_sql_20261225020000_add_notification_sound_preference',
  NOW(),
  '20261225020000_add_notification_sound_preference',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261225020000_add_notification_sound_preference'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261225020000_add_notification_sound_preference/down.sql).
