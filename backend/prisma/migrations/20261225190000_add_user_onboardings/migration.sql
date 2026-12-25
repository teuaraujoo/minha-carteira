BEGIN;

-- CreateEnum: OnboardingGoal
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OnboardingGoal') THEN
    CREATE TYPE "OnboardingGoal" AS ENUM (
      'CONTROL_SPENDING',
      'TRACK_FIXED_BILLS',
      'SAVE_FOR_GOAL',
      'SHARED_GROUPS'
    );
  END IF;
END
$$;

-- CreateTable: user_onboardings
CREATE TABLE IF NOT EXISTS "user_onboardings" (
  "user_id" UUID NOT NULL,
  "primary_goals" "OnboardingGoal"[] NOT NULL DEFAULT ARRAY[]::"OnboardingGoal"[],
  "welcome_completed_at" TIMESTAMP(3),
  "tour_completed_at" TIMESTAMP(3),
  "checklist_dismissed_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_onboardings_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_onboardings_user_id_fkey'
  ) THEN
    ALTER TABLE "user_onboardings"
      ADD CONSTRAINT "user_onboardings_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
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
  'manual_sql_20261225190000_add_user_onboardings',
  NOW(),
  '20261225190000_add_user_onboardings',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261225190000_add_user_onboardings'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
