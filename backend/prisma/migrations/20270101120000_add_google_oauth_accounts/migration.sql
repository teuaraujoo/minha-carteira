BEGIN;

-- Cria enum OAuthProvider de forma idempotente (sem bloco EXCEPTION)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OAuthProvider') THEN
    CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE');
  END IF;
END
$$;

-- Torna users.password_hash anulável para suportar usuários criados via login social
ALTER TABLE "users"
  ALTER COLUMN "password_hash" DROP NOT NULL;

-- Cria tabela de vínculos OAuth dos usuários
CREATE TABLE IF NOT EXISTS "user_oauth_accounts" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "provider" "OAuthProvider" NOT NULL,
  "provider_account_id" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "user_oauth_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_oauth_accounts_provider_provider_account_id_key"
  ON "user_oauth_accounts"("provider", "provider_account_id");

CREATE INDEX IF NOT EXISTS "user_oauth_accounts_user_id_idx"
  ON "user_oauth_accounts"("user_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_oauth_accounts_user_id_fkey'
  ) THEN
    ALTER TABLE "user_oauth_accounts"
      ADD CONSTRAINT "user_oauth_accounts_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;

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
  'manual_sql_20270101120000_add_google_oauth_accounts',
  NOW(),
  '20270101120000_add_google_oauth_accounts',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20270101120000_add_google_oauth_accounts'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
