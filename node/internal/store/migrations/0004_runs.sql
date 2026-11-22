-- Carried over from apps/server/drizzle/0004_runs.sql (DIW-955): the same tables and constraints.
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "runs_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"runner_id" uuid NOT NULL,
	"provider_account_id" uuid NOT NULL,
	"work_item_id" uuid,
	"profile_id" uuid,
	"adapter" text NOT NULL,
	"task_key" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"workspace" text NOT NULL,
	"project" text NOT NULL,
	"branch" text NOT NULL,
	"folder" text,
	"prompt" text NOT NULL,
	"stage" text NOT NULL,
	"state" text NOT NULL,
	"activity" text NOT NULL,
	"criteria_met" integer DEFAULT 0 NOT NULL,
	"criteria_total" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_tokens" bigint DEFAULT 0 NOT NULL,
	"cost_micro_usd" bigint DEFAULT 0 NOT NULL,
	"usage_exact" boolean DEFAULT true NOT NULL,
	"handoff_from" uuid,
	"checkpoint_sha" text,
	"last_event_seq" integer DEFAULT -1 NOT NULL,
	"pause_reason" text,
	"machine_done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "runs_state" CHECK ("runs"."state" IN ('queued', 'starting', 'running', 'waiting', 'paused', 'rate_limited', 'handed_off', 'succeeded', 'failed', 'cancelled')),
	CONSTRAINT "runs_pause_reason" CHECK ("runs"."pause_reason" IS NULL OR "runs"."pause_reason" IN ('requested', 'runner_stopping', 'outbox_full', 'rate_limited', 'machine_lost', 'machine_revoked'))
);

ALTER TABLE "runs" ADD CONSTRAINT "runs_runner_id_runners_id_fk" FOREIGN KEY ("runner_id") REFERENCES "public"."runners"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "runs_state_idx" ON "runs" USING btree ("state");
CREATE INDEX "runs_created_at_idx" ON "runs" USING btree ("created_at");