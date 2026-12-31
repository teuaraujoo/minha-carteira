BEGIN;

-- Nota de pré-condição: antes de reverter, certifique-se de que não existem
-- registros em goal_contributions/group_contributions com account_id NULL ou
-- contribuições sem transaction_id, nem transações/recorrências com type = 'TRANSFER'.

-- Restaura constraints originais de consistência quando compatível com os dados existentes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "goal_contributions"
    WHERE "kind" = 'CONTRIBUTION' AND "transaction_id" IS NULL
  ) THEN
    ALTER TABLE "goal_contributions"
      DROP CONSTRAINT IF EXISTS "goal_contributions_kind_consistency_check";
    ALTER TABLE "goal_contributions"
      ADD CONSTRAINT "goal_contributions_kind_consistency_check"
      CHECK (
        ("kind" = 'CONTRIBUTION' AND "transaction_id" IS NOT NULL AND "reversed_contribution_id" IS NULL)
        OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
      );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "group_contributions"
    WHERE "kind" = 'CONTRIBUTION' AND "transaction_id" IS NULL
  ) THEN
    ALTER TABLE "group_contributions"
      DROP CONSTRAINT IF EXISTS "chk_group_contributions_kind_consistency";
    ALTER TABLE "group_contributions"
      ADD CONSTRAINT "chk_group_contributions_kind_consistency"
      CHECK (
        ("kind" = 'CONTRIBUTION' AND "transaction_id" IS NOT NULL AND "reversed_contribution_id" IS NULL)
        OR ("kind" = 'REVERSAL' AND "transaction_id" IS NULL AND "reversed_contribution_id" IS NOT NULL)
      );
  END IF;
END
$$;

-- DropConstraints & DropForeignKeys: goal_contributions
ALTER TABLE "goal_contributions"
  DROP CONSTRAINT IF EXISTS "chk_goal_contributions_destination_account_diff",
  DROP CONSTRAINT IF EXISTS "goal_contributions_destination_account_id_fkey";

ALTER TABLE "goal_contributions"
  DROP COLUMN IF EXISTS "destination_account_id",
  DROP COLUMN IF EXISTS "mode";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "goal_contributions" WHERE "account_id" IS NULL) THEN
    ALTER TABLE "goal_contributions" ALTER COLUMN "account_id" SET NOT NULL;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "group_contributions" WHERE "account_id" IS NULL) THEN
    ALTER TABLE "group_contributions" ALTER COLUMN "account_id" SET NOT NULL;
  END IF;
END
$$;

-- DropConstraints, DropForeignKeys & DropIndex: recurring_transactions
ALTER TABLE "recurring_transactions"
  DROP CONSTRAINT IF EXISTS "chk_recurring_transactions_destination_account_diff",
  DROP CONSTRAINT IF EXISTS "recurring_transactions_destination_account_id_fkey";

DROP INDEX IF EXISTS "recurring_transactions_user_id_destination_account_id_deleted_at_idx";

ALTER TABLE "recurring_transactions"
  DROP COLUMN IF EXISTS "destination_account_id";

-- DropConstraints, DropForeignKeys & DropIndex: transactions
ALTER TABLE "transactions"
  DROP CONSTRAINT IF EXISTS "chk_transactions_destination_account_diff",
  DROP CONSTRAINT IF EXISTS "transactions_destination_account_id_fkey";

DROP INDEX IF EXISTS "transactions_user_id_destination_account_id_deleted_at_idx";

ALTER TABLE "transactions"
  DROP COLUMN IF EXISTS "destination_account_id";

-- DropEnum
DROP TYPE IF EXISTS "GoalContributionMode";

-- Nota: PostgreSQL não suporta remover valores de ENUM diretamente sem recriar "TransactionType".

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261231120000_add_internal_transfers_and_hybrid_goals';

COMMIT;
