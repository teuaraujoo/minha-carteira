BEGIN;

-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ContributionKind') THEN
    CREATE TYPE "ContributionKind" AS ENUM ('CONTRIBUTION', 'REVERSAL');
  END IF;
END
$$;

-- AlterTable: goal_contributions
ALTER TABLE "goal_contributions"
  ADD COLUMN IF NOT EXISTS "kind" "ContributionKind" NOT NULL DEFAULT 'CONTRIBUTION',
  ALTER COLUMN "transaction_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "reversed_contribution_id" UUID;

CREATE UNIQUE INDEX IF NOT EXISTS "goal_contributions_reversed_contribution_id_key"
  ON "goal_contributions"("reversed_contribution_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'goal_contributions_reversed_contribution_id_fkey'
  ) THEN
    ALTER TABLE "goal_contributions"
      ADD CONSTRAINT "goal_contributions_reversed_contribution_id_fkey"
      FOREIGN KEY ("reversed_contribution_id") REFERENCES "goal_contributions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'goal_contributions_kind_consistency_check'
  ) THEN
    ALTER TABLE "goal_contributions"
      ADD CONSTRAINT "goal_contributions_kind_consistency_check"
      CHECK (
        ("kind" = 'CONTRIBUTION' AND "transaction_id" IS NOT NULL AND "reversed_contribution_id" IS NULL)
        OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
      );
  END IF;
END
$$;

-- AlterTable: group_contributions
ALTER TABLE "group_contributions"
  ADD COLUMN IF NOT EXISTS "kind" "ContributionKind" NOT NULL DEFAULT 'CONTRIBUTION',
  ALTER COLUMN "transaction_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "reversed_contribution_id" UUID;

CREATE UNIQUE INDEX IF NOT EXISTS "group_contributions_reversed_contribution_id_key"
  ON "group_contributions"("reversed_contribution_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'group_contributions_reversed_contribution_id_fkey'
  ) THEN
    ALTER TABLE "group_contributions"
      ADD CONSTRAINT "group_contributions_reversed_contribution_id_fkey"
      FOREIGN KEY ("reversed_contribution_id") REFERENCES "group_contributions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_group_contributions_kind_consistency'
  ) THEN
    ALTER TABLE "group_contributions"
      ADD CONSTRAINT "chk_group_contributions_kind_consistency"
      CHECK (
        ("kind" = 'CONTRIBUTION' AND "transaction_id" IS NOT NULL AND "reversed_contribution_id" IS NULL)
        OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
      );
  END IF;
END
$$;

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
  'manual_sql_20261216220000_add_contribution_reversal_kind',
  NOW(),
  '20261216220000_add_contribution_reversal_kind',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261216220000_add_contribution_reversal_kind'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261216220000_add_contribution_reversal_kind/down.sql).
