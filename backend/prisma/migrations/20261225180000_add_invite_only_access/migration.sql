BEGIN;

-- CreateEnum: AccessInviteStatus
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AccessInviteStatus') THEN
    CREATE TYPE "AccessInviteStatus" AS ENUM ('PENDING', 'USED', 'REVOKED');
  END IF;
END
$$;

-- CreateTable: system_settings
CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" VARCHAR(80) NOT NULL,
  "value" VARCHAR(255) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable: access_invites
CREATE TABLE IF NOT EXISTS "access_invites" (
  "id" UUID NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "status" "AccessInviteStatus" NOT NULL DEFAULT 'PENDING',
  "invited_by_user_id" UUID,
  "used_by_user_id" UUID,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "access_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "access_invites_email_status_expires_at_idx"
  ON "access_invites"("email", "status", "expires_at");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_access_invites_pending_email"
  ON "access_invites"("email")
  WHERE "status" = 'PENDING'::"AccessInviteStatus";

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'access_invites_invited_by_user_id_fkey'
  ) THEN
    ALTER TABLE "access_invites"
      ADD CONSTRAINT "access_invites_invited_by_user_id_fkey"
      FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'access_invites_used_by_user_id_fkey'
  ) THEN
    ALTER TABLE "access_invites"
      ADD CONSTRAINT "access_invites_used_by_user_id_fkey"
      FOREIGN KEY ("used_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

-- Seed inicial da flag invite_only_enabled (idempotente)
INSERT INTO "system_settings" ("key", "value", "updated_at")
VALUES ('invite_only_enabled', 'false', NOW())
ON CONFLICT ("key") DO NOTHING;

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
  'manual_sql_20261225180000_add_invite_only_access',
  NOW(),
  '20261225180000_add_invite_only_access',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261225180000_add_invite_only_access'
      AND "rolled_back_at" IS NULL
  );

COMMIT;
