BEGIN;

-- Remove registros de estorno antes de restaurar NOT NULL em transaction_id
DELETE FROM "goal_contributions" WHERE "kind" = 'REVERSAL';
DELETE FROM "group_contributions" WHERE "kind" = 'REVERSAL';

-- DropConstraint & DropIndex: group_contributions
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "chk_group_contributions_kind_consistency";
ALTER TABLE "group_contributions" DROP CONSTRAINT IF EXISTS "group_contributions_reversed_contribution_id_fkey";
DROP INDEX IF EXISTS "group_contributions_reversed_contribution_id_key";
ALTER TABLE "group_contributions"
  DROP COLUMN IF EXISTS "reversed_contribution_id",
  DROP COLUMN IF EXISTS "kind",
  ALTER COLUMN "transaction_id" SET NOT NULL;

-- DropConstraint & DropIndex: goal_contributions
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_kind_consistency_check";
ALTER TABLE "goal_contributions" DROP CONSTRAINT IF EXISTS "goal_contributions_reversed_contribution_id_fkey";
DROP INDEX IF EXISTS "goal_contributions_reversed_contribution_id_key";
ALTER TABLE "goal_contributions"
  DROP COLUMN IF EXISTS "reversed_contribution_id",
  DROP COLUMN IF EXISTS "kind",
  ALTER COLUMN "transaction_id" SET NOT NULL;

-- DropEnum
DROP TYPE IF EXISTS "ContributionKind";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261216220000_add_contribution_reversal_kind';

COMMIT;
