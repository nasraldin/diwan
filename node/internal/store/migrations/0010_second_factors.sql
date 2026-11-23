-- Passkeys, two-step codes and recovery codes for every person (DIW-957). The TypeScript
-- server keeps one owner's: passkeys and recovery codes belong to no one in particular, and the
-- owner's TOTP lives in "owner". Here each passkey and recovery code belongs to one person, and
-- an invited person's TOTP lives in "user_credentials", as their password does; the first
-- account's stays in "owner".

-- Every passkey and recovery code made before this migration was the one owner's.
DO $$
BEGIN
  IF (EXISTS (SELECT 1 FROM "passkeys") OR EXISTS (SELECT 1 FROM "recovery_codes"))
     AND NOT EXISTS (SELECT 1 FROM "owner") THEN
    RAISE EXCEPTION 'passkeys or recovery codes exist without an owner to give them to'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
END;
$$;

ALTER TABLE "passkeys" ADD COLUMN "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
UPDATE "passkeys" SET "user_id" = (SELECT "owner_id" FROM "owner" WHERE "id" = 1) WHERE "user_id" IS NULL;
ALTER TABLE "passkeys" ALTER COLUMN "user_id" SET NOT NULL;
CREATE INDEX "passkeys_user_id_idx" ON "passkeys" USING btree ("user_id");

ALTER TABLE "recovery_codes" ADD COLUMN "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
UPDATE "recovery_codes" SET "user_id" = (SELECT "owner_id" FROM "owner" WHERE "id" = 1) WHERE "user_id" IS NULL;
ALTER TABLE "recovery_codes" ALTER COLUMN "user_id" SET NOT NULL;
CREATE INDEX "recovery_codes_user_id_idx" ON "recovery_codes" USING btree ("user_id") WHERE "used_at" IS NULL;

-- An invited person's two-step sign-in, as "owner" holds the first account's: the active secret
-- and when it was confirmed (both or neither), the last step used, and a secret being set up.
ALTER TABLE "user_credentials" ADD COLUMN "totp_secret_ref" uuid REFERENCES "secrets"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "user_credentials" ADD COLUMN "totp_confirmed_at" timestamp with time zone;
ALTER TABLE "user_credentials" ADD COLUMN "totp_last_used_step" bigint;
ALTER TABLE "user_credentials" ADD COLUMN "totp_pending_secret_ref" uuid REFERENCES "secrets"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "user_credentials" ADD CONSTRAINT "user_credentials_totp_confirmed"
  CHECK (("user_credentials"."totp_secret_ref" IS NULL) = ("user_credentials"."totp_confirmed_at" IS NULL));
