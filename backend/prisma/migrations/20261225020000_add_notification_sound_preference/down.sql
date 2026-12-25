BEGIN;

-- AlterTable
ALTER TABLE "notification_preferences"
DROP COLUMN IF EXISTS "sound_enabled";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261225020000_add_notification_sound_preference';

COMMIT;
