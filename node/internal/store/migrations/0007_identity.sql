-- People, their role in the installation and what they may reach (DIW-954, DIW-955):
-- proto/app/identity/v1/identity.proto, ADR-0018, ADR-0032 and
-- docs/platform/collaboration-and-authority.md. The single-owner tables above keep their meaning
-- until DIW-956 ports sign-in.

-- The roles a person can hold. Community has these four (ADR-0032); Enterprise may add more, so
-- they are rows a foreign key checks, not a fixed list in a constraint.
CREATE TABLE "roles" (
	"id" text PRIMARY KEY NOT NULL,
	CONSTRAINT "roles_id_form" CHECK ("roles"."id" ~ '^[a-z][a-z_]{1,31}$')
);
INSERT INTO "roles" ("id") VALUES ('owner'), ('admin'), ('member'), ('viewer');

CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"preferred_name" text NOT NULL,
	"email" text NOT NULL,
	-- The person's one role in the installation (ADR-0032).
	"role" text NOT NULL REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	-- When the person was removed; their sessions end then (DIW-956). Null while a member.
	"removed_at" timestamp with time zone,
	CONSTRAINT "users_full_name" CHECK (char_length("users"."full_name") BETWEEN 1 AND 200),
	CONSTRAINT "users_preferred_name" CHECK (char_length("users"."preferred_name") BETWEEN 1 AND 200),
	CONSTRAINT "users_email" CHECK (char_length("users"."email") BETWEEN 3 AND 320 AND "users"."email" LIKE '%_@_%')
);
-- One account per address, whatever its case.
CREATE UNIQUE INDEX "users_email_key" ON "users" USING btree (lower("email"));

-- An installation always keeps an Owner who has not been removed once it has an account: the
-- first account is an Owner, and the last Owner can be neither removed, deleted nor changed to
-- another role (ADR-0032), even when no one else is left. Checked once per statement, after it,
-- so a statement that adds an Owner and changes another in one go is judged on its result.
--
-- Two transactions that each demote or remove a different Owner must not both pass (write skew:
-- each sees the other's Owner still there). So every statement that changes users first takes a
-- transaction-level lock (users_serialise_changes), which makes such changes run one after the
-- other; and the check locks the rows of the Owners it counts. Under READ COMMITTED the check
-- then reads what the other transaction committed and refuses the second change; under
-- REPEATABLE READ and SERIALIZABLE, locking an Owner row another transaction changed after this
-- one's snapshot fails with a serialisation error, so the second change is refused there too.
CREATE FUNCTION "users_serialise_changes"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- One key for every change to users; held until the transaction ends.
  PERFORM pg_advisory_xact_lock(7307141175633244001);
  RETURN NULL;
END;
$$;
CREATE TRIGGER "users_serialise_changes"
  BEFORE INSERT OR UPDATE OR DELETE ON "users"
  FOR EACH STATEMENT EXECUTE FUNCTION "users_serialise_changes"();

CREATE FUNCTION "users_keep_an_owner"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "users" WHERE "removed_at" IS NULL AND "role" = 'owner' FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "users" WHERE "removed_at" IS NULL AND "role" = 'owner') THEN
    RETURN NULL;
  END IF;
  -- No Owner is left: refused while any account remains, and for a delete that took the last one.
  IF EXISTS (SELECT 1 FROM "users") THEN
    RAISE EXCEPTION 'an installation must keep an Owner who has not been removed'
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM "deleted_users" WHERE "removed_at" IS NULL AND "role" = 'owner') THEN
      RAISE EXCEPTION 'an installation must keep an Owner who has not been removed'
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER "users_keep_an_owner"
  AFTER INSERT OR UPDATE ON "users"
  FOR EACH STATEMENT EXECUTE FUNCTION "users_keep_an_owner"();
-- A separate trigger for deletes: only it can see the rows deleted (a transition table).
CREATE TRIGGER "users_keep_an_owner_on_delete"
  AFTER DELETE ON "users" REFERENCING OLD TABLE AS "deleted_users"
  FOR EACH STATEMENT EXECUTE FUNCTION "users_keep_an_owner"();

-- A person's access to one workspace or one project; what they may do there is their role's.
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	"workspace_id" uuid REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	-- Projects have no table yet; this reference is checked when they do.
	"project_id" uuid,
	-- Who granted it.
	"granted_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
	"granted_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	-- When it was revoked; null while it holds.
	"revoked_at" timestamp with time zone,
	CONSTRAINT "memberships_one_scope" CHECK (("memberships"."workspace_id" IS NULL) <> ("memberships"."project_id" IS NULL))
);
-- At most one membership in force per person and workspace, and per person and project.
CREATE UNIQUE INDEX "memberships_user_workspace_key" ON "memberships" USING btree ("user_id", "workspace_id")
	WHERE "revoked_at" IS NULL AND "workspace_id" IS NOT NULL;
CREATE UNIQUE INDEX "memberships_user_project_key" ON "memberships" USING btree ("user_id", "project_id")
	WHERE "revoked_at" IS NULL AND "project_id" IS NOT NULL;
CREATE INDEX "memberships_workspace_id_idx" ON "memberships" USING btree ("workspace_id");
