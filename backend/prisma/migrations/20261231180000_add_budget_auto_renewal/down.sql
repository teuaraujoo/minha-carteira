BEGIN;

-- Reverte índice e colunas de renovação automática de orçamentos de forma idempotente
DROP INDEX IF EXISTS "budgets_auto_renew_auto_renewed_to_competence_year_month_idx";

ALTER TABLE "budgets"
  DROP COLUMN IF EXISTS "auto_renewed_to_competence",
  DROP COLUMN IF EXISTS "auto_renew";

DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    DELETE FROM "_prisma_migrations"
    WHERE "migration_name" = '20261231180000_add_budget_auto_renewal';
  END IF;
END
$$;

COMMIT;
