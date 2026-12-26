BEGIN;

-- DropForeignKey
ALTER TABLE "user_onboardings"
  DROP CONSTRAINT IF EXISTS "user_onboardings_user_id_fkey";

-- DropTable
DROP TABLE IF EXISTS "user_onboardings";

-- DropEnum
DROP TYPE IF EXISTS "OnboardingGoal";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261225190000_add_user_onboardings';

COMMIT;
