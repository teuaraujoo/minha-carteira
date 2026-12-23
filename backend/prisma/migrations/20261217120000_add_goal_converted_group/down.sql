BEGIN;

-- DropConstraint & DropIndex: goals
ALTER TABLE "goals" DROP CONSTRAINT IF EXISTS "goals_converted_group_id_fkey";
DROP INDEX IF EXISTS "goals_converted_group_id_key";
ALTER TABLE "goals" DROP COLUMN IF EXISTS "converted_group_id";

-- Nota: PostgreSQL não suporta remover valor de ENUM diretamente sem recriar o tipo "GoalStatus".

-- UnregisterMigration
DELETE FROM "_prisma_migrations"
WHERE "migration_name" = '20261217120000_add_goal_converted_group';

COMMIT;
