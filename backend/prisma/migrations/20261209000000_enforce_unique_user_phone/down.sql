-- DropTrigger
DROP TRIGGER IF EXISTS "users_enforce_unique_phone_trigger" ON "users";

-- DropFunction
DROP FUNCTION IF EXISTS "enforce_unique_user_phone"();

-- DropIndex
DROP INDEX IF EXISTS "users_phone_idx";
