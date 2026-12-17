-- AlterEnum (executado fora da transação por compatibilidade com PostgreSQL)
ALTER TYPE "GoalStatus" ADD VALUE IF NOT EXISTS 'CONVERTED';

BEGIN;

-- AlterTable: goals
ALTER TABLE "goals"
  ADD COLUMN IF NOT EXISTS "converted_group_id" UUID;

CREATE UNIQUE INDEX IF NOT EXISTS "goals_converted_group_id_key"
  ON "goals"("converted_group_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'goals_converted_group_id_fkey'
  ) THEN
    ALTER TABLE "goals"
      ADD CONSTRAINT "goals_converted_group_id_fkey"
      FOREIGN KEY ("converted_group_id") REFERENCES "groups"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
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
  'manual_sql_20261217120000_add_goal_converted_group',
  NOW(),
  '20261217120000_add_goal_converted_group',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261217120000_add_goal_converted_group'
  );

COMMIT;
