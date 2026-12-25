BEGIN;

-- DropForeignKey
ALTER TABLE "access_invites" DROP CONSTRAINT IF EXISTS "access_invites_used_by_user_id_fkey";
ALTER TABLE "access_invites" DROP CONSTRAINT IF EXISTS "access_invites_invited_by_user_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "uq_access_invites_pending_email";
DROP INDEX IF EXISTS "access_invites_email_status_expires_at_idx";

-- DropTable
DROP TABLE IF EXISTS "access_invites";
DROP TABLE IF EXISTS "system_settings";

-- DropEnum
DROP TYPE IF EXISTS "AccessInviteStatus";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261225180000_add_invite_only_access';

COMMIT;
