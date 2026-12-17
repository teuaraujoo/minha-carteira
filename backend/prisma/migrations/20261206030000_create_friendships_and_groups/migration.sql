BEGIN;

-- CreateEnum
CREATE TYPE "FriendshipStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'BLOCKED');
CREATE TYPE "GroupStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "GroupMemberRole" AS ENUM ('OWNER', 'MEMBER');
CREATE TYPE "GroupMemberStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'LEFT', 'REMOVED');

-- CreateTable: friendships
CREATE TABLE "friendships" (
  "id" UUID NOT NULL,
  "requester_id" UUID NOT NULL,
  "addressee_id" UUID NOT NULL,
  "status" "FriendshipStatus" NOT NULL DEFAULT 'PENDING',
  "blocked_by_id" UUID,
  "accepted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "friendships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_friendships_no_self" CHECK ("requester_id" <> "addressee_id")
);

CREATE UNIQUE INDEX "uq_friendships_normalized_pair"
ON "friendships" (LEAST("requester_id", "addressee_id"), GREATEST("requester_id", "addressee_id"));

CREATE INDEX "friendships_requester_id_status_idx" ON "friendships"("requester_id", "status");
CREATE INDEX "friendships_addressee_id_status_idx" ON "friendships"("addressee_id", "status");

ALTER TABLE "friendships"
ADD CONSTRAINT "friendships_requester_id_fkey"
FOREIGN KEY ("requester_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "friendships"
ADD CONSTRAINT "friendships_addressee_id_fkey"
FOREIGN KEY ("addressee_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: groups
CREATE TABLE "groups" (
  "id" UUID NOT NULL,
  "owner_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "description" VARCHAR(255),
  "goal" DECIMAL(14, 2),
  "amount" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "target_date" TIMESTAMP(3),
  "status" "GroupStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_groups_goal_positive" CHECK ("goal" IS NULL OR "goal" > 0),
  CONSTRAINT "chk_groups_amount_non_negative" CHECK ("amount" >= 0),
  CONSTRAINT "chk_groups_name_not_blank" CHECK (char_length(btrim("name")) >= 2)
);

CREATE INDEX "groups_owner_id_status_idx" ON "groups"("owner_id", "status");

ALTER TABLE "groups"
ADD CONSTRAINT "groups_owner_id_fkey"
FOREIGN KEY ("owner_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: group_members
CREATE TABLE "group_members" (
  "id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "invited_by_id" UUID,
  "role" "GroupMemberRole" NOT NULL DEFAULT 'MEMBER',
  "status" "GroupMemberStatus" NOT NULL DEFAULT 'PENDING',
  "entered_at" TIMESTAMP(3),
  "left_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "group_members_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "group_members_group_id_user_id_key" ON "group_members"("group_id", "user_id");
CREATE INDEX "group_members_user_id_status_idx" ON "group_members"("user_id", "status");
CREATE INDEX "group_members_group_id_status_idx" ON "group_members"("group_id", "status");

ALTER TABLE "group_members"
ADD CONSTRAINT "group_members_group_id_fkey"
FOREIGN KEY ("group_id") REFERENCES "groups"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_members"
ADD CONSTRAINT "group_members_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_members"
ADD CONSTRAINT "group_members_invited_by_id_fkey"
FOREIGN KEY ("invited_by_id") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: group_contributions
CREATE TABLE "group_contributions" (
  "id" UUID NOT NULL,
  "group_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "transaction_id" UUID NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL,
  "description" VARCHAR(160),
  "contributed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "group_contributions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_group_contributions_amount_positive" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "group_contributions_transaction_id_key" ON "group_contributions"("transaction_id");
CREATE INDEX "group_contributions_group_id_contributed_at_idx" ON "group_contributions"("group_id", "contributed_at");
CREATE INDEX "group_contributions_user_id_contributed_at_idx" ON "group_contributions"("user_id", "contributed_at");

ALTER TABLE "group_contributions"
ADD CONSTRAINT "group_contributions_group_id_fkey"
FOREIGN KEY ("group_id") REFERENCES "groups"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_contributions"
ADD CONSTRAINT "group_contributions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "group_contributions"
ADD CONSTRAINT "group_contributions_account_id_fkey"
FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "group_contributions"
ADD CONSTRAINT "group_contributions_transaction_id_fkey"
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
  'manual_sql_20261206030000_create_friendships_and_groups',
  NOW(),
  '20261206030000_create_friendships_and_groups',
  NULL,
  NULL,
  NOW(),
  1
WHERE to_regclass('public._prisma_migrations') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261206030000_create_friendships_and_groups'
      AND "rolled_back_at" IS NULL
  );

COMMIT;

-- Rollback manual: consulte down.sql neste mesmo diretório (20261206030000_create_friendships_and_groups/down.sql).
