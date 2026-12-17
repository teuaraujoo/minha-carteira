BEGIN;

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateTable
CREATE TABLE "goals" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(255),
  "color" VARCHAR(7),
  "icon" VARCHAR(40),
  "target_amount" DECIMAL(14, 2),
  "current_amount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "target_date" DATE,
  "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "goals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goals_name_not_blank_check" CHECK (char_length(btrim("name")) >= 2),
  CONSTRAINT "goals_target_amount_positive_check" CHECK ("target_amount" IS NULL OR "target_amount" > 0),
  CONSTRAINT "goals_current_amount_non_negative_check" CHECK ("current_amount" >= 0)
);

-- CreateTable
CREATE TABLE "goal_contributions" (
  "id" UUID NOT NULL,
  "goal_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL,
  "description" VARCHAR(160),
  "contributed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "goal_contributions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goal_contributions_amount_positive_check" CHECK ("amount" > 0)
);

-- CreateIndex
CREATE INDEX "goals_user_id_status_idx" ON "goals"("user_id", "status");
CREATE INDEX "goals_user_id_target_date_idx" ON "goals"("user_id", "target_date");

CREATE UNIQUE INDEX "goal_contributions_transaction_id_key" ON "goal_contributions"("transaction_id");
CREATE INDEX "goal_contributions_goal_id_contributed_at_idx" ON "goal_contributions"("goal_id", "contributed_at");
CREATE INDEX "goal_contributions_user_id_contributed_at_idx" ON "goal_contributions"("user_id", "contributed_at");

-- AddForeignKey
ALTER TABLE "goals"
ADD CONSTRAINT "goals_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "goal_contributions"
ADD CONSTRAINT "goal_contributions_goal_id_fkey"
FOREIGN KEY ("goal_id") REFERENCES "goals"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "goal_contributions"
ADD CONSTRAINT "goal_contributions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "goal_contributions"
ADD CONSTRAINT "goal_contributions_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "goal_contributions"
ADD CONSTRAINT "goal_contributions_transaction_id_fkey"
FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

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
  'manual_sql_20261206033700_add_goals',
  NOW(),
  '20261206033700_add_goals',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261206033700_add_goals'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261206033700_add_goals/down.sql).
