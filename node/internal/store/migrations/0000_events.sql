-- Carried over from apps/server/drizzle/0000_events.sql (DIW-955): the same tables and constraints.
CREATE TABLE "event_log_head" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "event_log_head_single_row" CHECK ("event_log_head"."id" = 1)
);

CREATE TABLE "events" (
	"seq" bigint PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"run_id" uuid,
	"run_seq" integer,
	CONSTRAINT "events_run_ref" CHECK (("events"."type" = 'run.event') = ("events"."run_id" IS NOT NULL AND "events"."run_seq" IS NOT NULL))
);

CREATE UNIQUE INDEX "events_run_id_run_seq_key" ON "events" USING btree ("run_id","run_seq");