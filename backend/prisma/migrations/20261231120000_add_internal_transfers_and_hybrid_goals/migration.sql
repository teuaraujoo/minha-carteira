BEGIN;

-- AlterEnum (PostgreSQL 12+ permite ADD VALUE dentro da transação quando o novo valor não é usado no mesmo bloco)
ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER';

-- CreateEnum (sem bloco EXCEPTION para evitar subtransação implícita)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'GoalContributionMode') THEN
    CREATE TYPE "GoalContributionMode" AS ENUM ('EXPENSE', 'TRANSFER', 'RECORD_ONLY');
  END IF;
END
$$;

-- AlterTable: transactions
ALTER TABLE "transactions"
  ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;

CREATE INDEX IF NOT EXISTS "transactions_user_id_destination_account_id_deleted_at_idx"
  ON "transactions"("user_id", "destination_account_id", "deleted_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'transactions_destination_account_id_fkey'
  ) THEN
    ALTER TABLE "transactions"
      ADD CONSTRAINT "transactions_destination_account_id_fkey"
      FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_transactions_destination_account_diff'
  ) THEN
    ALTER TABLE "transactions"
      ADD CONSTRAINT "chk_transactions_destination_account_diff"
      CHECK ("destination_account_id" IS NULL OR "destination_account_id" <> "account_id");
  END IF;
END
$$;

-- AlterTable: recurring_transactions
ALTER TABLE "recurring_transactions"
  ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;

CREATE INDEX IF NOT EXISTS "recurring_transactions_user_id_destination_account_id_deleted_at_idx"
  ON "recurring_transactions"("user_id", "destination_account_id", "deleted_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'recurring_transactions_destination_account_id_fkey'
  ) THEN
    ALTER TABLE "recurring_transactions"
      ADD CONSTRAINT "recurring_transactions_destination_account_id_fkey"
      FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_recurring_transactions_destination_account_diff'
  ) THEN
    ALTER TABLE "recurring_transactions"
      ADD CONSTRAINT "chk_recurring_transactions_destination_account_diff"
      CHECK ("destination_account_id" IS NULL OR "account_id" IS NULL OR "destination_account_id" <> "account_id");
  END IF;
END
$$;

-- AlterTable: goal_contributions
ALTER TABLE "goal_contributions"
  ADD COLUMN IF NOT EXISTS "mode" "GoalContributionMode" NOT NULL DEFAULT 'EXPENSE',
  ADD COLUMN IF NOT EXISTS "destination_account_id" UUID;

ALTER TABLE "goal_contributions"
  ALTER COLUMN "account_id" DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'goal_contributions_destination_account_id_fkey'
  ) THEN
    ALTER TABLE "goal_contributions"
      ADD CONSTRAINT "goal_contributions_destination_account_id_fkey"
      FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_goal_contributions_destination_account_diff'
  ) THEN
    ALTER TABLE "goal_contributions"
      ADD CONSTRAINT "chk_goal_contributions_destination_account_diff"
      CHECK ("destination_account_id" IS NULL OR "account_id" IS NULL OR "destination_account_id" <> "account_id");
  END IF;
END
$$;

-- Atualiza constraint de consistência para permitir contribuições RECORD_ONLY sem transação vinculada
ALTER TABLE "goal_contributions"
  DROP CONSTRAINT IF EXISTS "goal_contributions_kind_consistency_check";

ALTER TABLE "goal_contributions"
  ADD CONSTRAINT "goal_contributions_kind_consistency_check"
  CHECK (
    (
      "kind" = 'CONTRIBUTION'
      AND "reversed_contribution_id" IS NULL
      AND (
        ("mode" = 'RECORD_ONLY' AND "transaction_id" IS NULL)
        OR ("mode" <> 'RECORD_ONLY' AND "transaction_id" IS NOT NULL)
      )
    )
    OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
  );

-- AlterTable: group_contributions
ALTER TABLE "group_contributions"
  ALTER COLUMN "account_id" DROP NOT NULL;

-- Atualiza constraint de consistência para aceitar contribuições RECORD_ONLY migradas via from-goal
ALTER TABLE "group_contributions"
  DROP CONSTRAINT IF EXISTS "chk_group_contributions_kind_consistency";

ALTER TABLE "group_contributions"
  ADD CONSTRAINT "chk_group_contributions_kind_consistency"
  CHECK (
    ("kind" = 'CONTRIBUTION' AND "reversed_contribution_id" IS NULL)
    OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
  );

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
  'manual_sql_20261231120000_internal_transfers_hybrid_goals',
  NOW(),
  '20261231120000_add_internal_transfers_and_hybrid_goals',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261231120000_add_internal_transfers_and_hybrid_goals'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
