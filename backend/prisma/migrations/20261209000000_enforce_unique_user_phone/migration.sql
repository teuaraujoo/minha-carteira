-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- Enforce unique phone for all new accounts and phone updates without breaking legacy duplicate records
CREATE OR REPLACE FUNCTION "enforce_unique_user_phone"()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW."phone" IS DISTINCT FROM OLD."phone" THEN
    PERFORM pg_advisory_xact_lock(hashtext('user_phone:' || NEW."phone"));
    IF EXISTS (
      SELECT 1
      FROM "users"
      WHERE "phone" = NEW."phone"
        AND "id" <> NEW."id"
    ) THEN
      RAISE EXCEPTION 'Este número de telefone já está em uso.'
        USING ERRCODE = '23505', CONSTRAINT = 'users_phone_key';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "users_enforce_unique_phone_trigger"
BEFORE INSERT OR UPDATE OF "phone" ON "users"
FOR EACH ROW
EXECUTE FUNCTION "enforce_unique_user_phone"();
