BEGIN;

-- DropColumn: users
ALTER TABLE "users"
  DROP COLUMN IF EXISTS "allow_group_invites",
  DROP COLUMN IF EXISTS "allow_friend_requests";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261225020000_add_user_invite_preferences';

COMMIT;
