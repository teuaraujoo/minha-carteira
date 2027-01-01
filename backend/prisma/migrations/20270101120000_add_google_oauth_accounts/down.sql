BEGIN;

-- Valida ausência de usuários sem senha antes de restaurar NOT NULL em users.password_hash
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" WHERE "password_hash" IS NULL) THEN
    RAISE EXCEPTION 'Não é possível reverter a migration: existem usuários sem senha cadastrada (password_hash IS NULL).';
  END IF;
END
$$;

-- Remove constraints, índices e tabela user_oauth_accounts
ALTER TABLE "user_oauth_accounts"
  DROP CONSTRAINT IF EXISTS "user_oauth_accounts_user_id_fkey";

DROP INDEX IF EXISTS "user_oauth_accounts_user_id_idx";
DROP INDEX IF EXISTS "user_oauth_accounts_provider_provider_account_id_key";

DROP TABLE IF EXISTS "user_oauth_accounts";

DROP TYPE IF EXISTS "OAuthProvider";

-- Restaura obrigatoriedade de password_hash após validar ausência de nulos
ALTER TABLE "users"
  ALTER COLUMN "password_hash" SET NOT NULL;

-- Remove registro da migration no controle do Prisma
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    DELETE FROM "_prisma_migrations"
    WHERE "migration_name" = '20270101120000_add_google_oauth_accounts';
  END IF;
END
$$;

COMMIT;
