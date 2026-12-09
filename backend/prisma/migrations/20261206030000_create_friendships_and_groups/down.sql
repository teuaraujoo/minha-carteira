BEGIN;

-- DropForeignKey: group_contributions
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "group_contributions_transaction_id_fkey";
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "group_contributions_account_id_fkey";
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "group_contributions_user_id_fkey";
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "group_contributions_group_id_fkey";

-- DropForeignKey: group_members
ALTER TABLE "group_members" DROP CONSTRAINT IF EXISTS "group_members_invited_by_id_fkey";
ALTER TABLE "group_members" DROP CONSTRAINT IF EXISTS "group_members_user_id_fkey";
ALTER TABLE "group_members" DROP CONSTRAINT IF EXISTS "group_members_group_id_fkey";

-- DropForeignKey: groups
ALTER TABLE "groups" DROP CONSTRAINT IF EXISTS "groups_owner_id_fkey";

-- DropForeignKey: friendships
ALTER TABLE "friendships" DROP CONSTRAINT IF EXISTS "friendships_addressee_id_fkey";
ALTER TABLE "friendships" DROP CONSTRAINT IF EXISTS "friendships_requester_id_fkey";

-- DropTable
DROP TABLE IF EXISTS "group_contributions";
DROP TABLE IF EXISTS "group_members";
DROP TABLE IF EXISTS "groups";
DROP TABLE IF EXISTS "friendships";

-- DropEnum
DROP TYPE IF EXISTS "GroupMemberStatus";
DROP TYPE IF EXISTS "GroupMemberRole";
DROP TYPE IF EXISTS "GroupStatus";
DROP TYPE IF EXISTS "FriendshipStatus";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261206030000_create_friendships_and_groups';

COMMIT;
