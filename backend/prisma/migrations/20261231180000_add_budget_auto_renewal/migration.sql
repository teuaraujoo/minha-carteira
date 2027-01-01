BEGIN;

-- Adiciona suporte à renovação automática mensal nos orçamentos
ALTER TABLE "budgets"
  ADD COLUMN IF NOT EXISTS "auto_renew" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "auto_renewed_to_competence" VARCHAR(7);

CREATE INDEX IF NOT EXISTS "budgets_auto_renew_auto_renewed_to_competence_year_month_idx"
  ON "budgets"("auto_renew", "auto_renewed_to_competence", "year", "month");

-- Registro idempotente da migration no controle do Prisma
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
  'manual_sql_20261231180000_add_budget_auto_renewal',
  NOW(),
  '20261231180000_add_budget_auto_renewal',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261231180000_add_budget_auto_renewal'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
