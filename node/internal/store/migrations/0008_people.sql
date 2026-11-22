-- People who are not the first account (DIW-956): every device belongs to one person, invited
-- people have their own password and failed-attempt lock, and an Owner or Admin invites them
-- with a one-time token. The first account keeps its credentials in "owner" (0002) as the
-- TypeScript server does; it is also a row of "users" with the same id and the role 'owner'.

-- An installation made before this migration has its one owner in "owner" only: it becomes a
-- row of "users" too, an Owner, with the same id (as a first account made after it is).
INSERT INTO "users" ("id", "full_name", "preferred_name", "email", "role", "created_at")
	SELECT "owner_id", "full_name", "preferred_name", "email", 'owner', "created_at" FROM "owner"
	WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = "owner"."owner_id");

-- The person a device belongs to; their removal revokes it. Every device made before this
-- migration was the one owner's; a device can only be made with or after the owner (the first
-- device signs in in the transaction that creates the owner), so one with no owner to give it
-- to cannot exist: if it does, the migration stops instead of guessing.
ALTER TABLE "devices" ADD COLUMN "user_id" uuid REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "devices") AND NOT EXISTS (SELECT 1 FROM "owner") THEN
    RAISE EXCEPTION 'devices exist without an owner to give them to'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
END;
$$;
UPDATE "devices" SET "user_id" = (SELECT "owner_id" FROM "owner" WHERE "id" = 1) WHERE "user_id" IS NULL;
ALTER TABLE "devices" ALTER COLUMN "user_id" SET NOT NULL;
CREATE INDEX "devices_user_id_idx" ON "devices" USING btree ("user_id");

-- The password and failed-attempt lock of an invited person, as "owner" holds the first account's.
CREATE TABLE "user_credentials" (
	"user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	"password_hash" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"lock_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_failed_at" timestamp with time zone,
	CONSTRAINT "user_credentials_failed_attempts" CHECK ("user_credentials"."failed_attempts" >= 0 AND "user_credentials"."lock_count" >= 0)
);

-- The failed-attempt lock of an address with no active account (unknown, or its person
-- removed), so it locks on the same schedule as an account's and its answers do not say whether
-- the address has one. Keyed by the SHA-256 of the lower-cased, trimmed address, in lowercase
-- hex; the address itself is never stored.
--
-- Every lock forgets after a quiet day: a failure more than 24 hours after the one before starts
-- the count and the escalation again (auth.LockWindow). The longest lock is 60 minutes, so a
-- row whose last failure is 24 hours old holds nothing an absent row would not; sign-in deletes
-- a bounded batch of such rows each time it writes one, so an outsider cannot fill the disk.
CREATE TABLE "sign_in_attempts" (
	"address_hash" text PRIMARY KEY NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"lock_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_failed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sign_in_attempts_address_hash" CHECK ("sign_in_attempts"."address_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "sign_in_attempts_failed_attempts" CHECK ("sign_in_attempts"."failed_attempts" >= 0 AND "sign_in_attempts"."lock_count" >= 0)
);

CREATE INDEX "sign_in_attempts_last_failed_at_idx" ON "sign_in_attempts" USING btree ("last_failed_at");

-- When the first account last failed to sign in, for the same quiet-day rule.
ALTER TABLE "owner" ADD COLUMN "last_failed_at" timestamp with time zone;

-- An invitation to join with a role. Only the hash of its token is stored; it is used once.
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
	"invited_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" uuid REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitations_email" CHECK (char_length("invitations"."email") BETWEEN 3 AND 320 AND "invitations"."email" LIKE '%_@_%'),
	CONSTRAINT "invitations_accepted" CHECK (("invitations"."accepted_at" IS NULL) = ("invitations"."accepted_by" IS NULL))
);
-- One open invitation per address, whatever its case.
CREATE UNIQUE INDEX "invitations_open_email_key" ON "invitations" USING btree (lower("email"))
	WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;
