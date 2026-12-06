BEGIN;

-- DropForeignKey
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_transaction_id_fkey";
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_account_id_fkey";
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_user_id_fkey";
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_goal_id_fkey";
ALTER TABLE "goals" DROP CONSTRAINT IF EXISTS "goals_user_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "goal_contributions_user_id_contributed_at_idx";
DROP INDEX IF EXISTS "goal_contributions_goal_id_contributed_at_idx";
DROP INDEX IF EXISTS "goal_contributions_transaction_id_key";
DROP INDEX IF EXISTS "goals_user_id_target_date_idx";
DROP INDEX IF EXISTS "goals_user_id_status_idx";

-- DropTable
DROP TABLE IF EXISTS "goal_contributions";
DROP TABLE IF EXISTS "goals";

-- DropEnum
DROP TYPE IF EXISTS "GoalStatus";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261206033700_add_goals';

COMMIT;
