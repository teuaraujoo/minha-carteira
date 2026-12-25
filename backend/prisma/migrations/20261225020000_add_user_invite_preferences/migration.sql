-- AlterTable
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "allow_friend_requests" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "allow_group_invites" BOOLEAN NOT NULL DEFAULT true;
