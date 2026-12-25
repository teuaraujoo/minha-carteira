BEGIN;

ALTER TABLE "notification_preferences" DROP CONSTRAINT IF EXISTS "notification_preferences_user_id_fkey";
DROP TABLE IF EXISTS "notification_preferences";

ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_user_id_fkey";
DROP INDEX IF EXISTS "notifications_user_id_action_type_action_entity_id_idx";
DROP INDEX IF EXISTS "notifications_user_id_read_at_idx";
DROP INDEX IF EXISTS "notifications_user_id_created_at_idx";
DROP INDEX IF EXISTS "notifications_user_id_dedupe_key_key";
DROP TABLE IF EXISTS "notifications";

DROP TYPE IF EXISTS "NotificationType";
DROP TYPE IF EXISTS "NotificationCategory";

DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261224200000_add_notifications_and_preferences';

COMMIT;
