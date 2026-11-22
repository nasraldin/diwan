-- Carried over from apps/server/drizzle/0005_workspaces.sql (DIW-955): the same tables and constraints.
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"icon" text NOT NULL,
	"default_preset_id" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "workspaces_default_preset" CHECK ("workspaces"."default_preset_id" IN ('supervised', 'balanced', 'autopilot'))
);

CREATE UNIQUE INDEX "workspaces_name_key" ON "workspaces" USING btree (lower("name"));
CREATE INDEX "workspaces_created_at_idx" ON "workspaces" USING btree ("created_at");