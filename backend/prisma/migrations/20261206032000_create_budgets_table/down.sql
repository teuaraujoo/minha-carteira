BEGIN;

-- DropForeignKey
ALTER TABLE "budgets" DROP CONSTRAINT IF EXISTS "budgets_category_id_fkey";
ALTER TABLE "budgets" DROP CONSTRAINT IF EXISTS "budgets_user_id_fkey";

-- DropIndex
DROP INDEX IF EXISTS "budgets_user_id_category_id_idx";
DROP INDEX IF EXISTS "budgets_user_id_year_month_idx";
DROP INDEX IF EXISTS "budgets_user_id_category_id_year_month_key";

-- DropTable
DROP TABLE IF EXISTS "budgets";

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261206032000_create_budgets_table';

COMMIT;
