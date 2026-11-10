CREATE TABLE "limit_events" (
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"provider_account_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"reset_at" timestamp with time zone,
	CONSTRAINT "limit_events_run_id_seq_pk" PRIMARY KEY("run_id","seq")
);
--> statement-breakpoint
CREATE TABLE "usage_records" (
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"provider_account_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"input_tokens" bigint NOT NULL,
	"output_tokens" bigint NOT NULL,
	"cache_tokens" bigint NOT NULL,
	"cost_micro_usd" bigint,
	"exact" boolean NOT NULL,
	CONSTRAINT "usage_records_run_id_seq_pk" PRIMARY KEY("run_id","seq"),
	CONSTRAINT "usage_records_counts" CHECK ("usage_records"."input_tokens" >= 0 AND "usage_records"."output_tokens" >= 0 AND "usage_records"."cache_tokens" >= 0 AND ("usage_records"."cost_micro_usd" IS NULL OR "usage_records"."cost_micro_usd" >= 0))
);
--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "cost_unpriced" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "usage_capped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "limit_events" ADD CONSTRAINT "limit_events_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "limit_events_account_at_idx" ON "limit_events" USING btree ("provider_account_id","at");--> statement-breakpoint
CREATE INDEX "usage_records_at_idx" ON "usage_records" USING btree ("at");--> statement-breakpoint
CREATE INDEX "usage_records_account_at_idx" ON "usage_records" USING btree ("provider_account_id","at");
--> statement-breakpoint
-- Backfill (DIW-114): one usage record and one limit event per run event already stored, so
-- usage from before this migration is counted by day and account too. Codex reported unknown
-- prices as 0 with exact false before costUsd could be null: those become unpriced.
INSERT INTO "usage_records" ("run_id", "seq", "provider_account_id", "at", "input_tokens", "output_tokens", "cache_tokens", "cost_micro_usd", "exact")
SELECT e."run_id", e."run_seq", r."provider_account_id", (e."payload"->>'at')::timestamptz,
	(e."payload"->'payload'->>'inputTokens')::bigint,
	(e."payload"->'payload'->>'outputTokens')::bigint,
	(e."payload"->'payload'->>'cacheTokens')::bigint,
	CASE
		WHEN jsonb_typeof(e."payload"->'payload'->'costUsd') <> 'number' THEN NULL
		WHEN r."adapter" = 'codex' AND (e."payload"->'payload'->>'costUsd')::numeric = 0
			AND (e."payload"->'payload'->>'exact')::boolean = false THEN NULL
		ELSE round((e."payload"->'payload'->>'costUsd')::numeric * 1000000)::bigint
	END,
	(e."payload"->'payload'->>'exact')::boolean
FROM "events" e
JOIN "runs" r ON r."id" = e."run_id"
WHERE e."type" = 'run.event' AND e."payload"->>'type' = 'usage'
	-- Only usage within today's bounds (06 §7): whole token counts up to 1 billion each and a cost
	-- up to $100,000 or none. Anything else could not be counted now and must not stop the migration.
	AND (e."payload"->'payload'->>'inputTokens') ~ '^[0-9]{1,10}$'
	AND (e."payload"->'payload'->>'outputTokens') ~ '^[0-9]{1,10}$'
	AND (e."payload"->'payload'->>'cacheTokens') ~ '^[0-9]{1,10}$'
	AND (e."payload"->'payload'->>'inputTokens')::bigint <= 1000000000
	AND (e."payload"->'payload'->>'outputTokens')::bigint <= 1000000000
	AND (e."payload"->'payload'->>'cacheTokens')::bigint <= 1000000000
	AND jsonb_typeof(e."payload"->'payload'->'exact') = 'boolean'
	AND (jsonb_typeof(e."payload"->'payload'->'costUsd') IS DISTINCT FROM 'number'
		OR (e."payload"->'payload'->>'costUsd')::numeric BETWEEN 0 AND 100000)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "runs" SET "cost_unpriced" = true
WHERE "id" IN (SELECT "run_id" FROM "usage_records" WHERE "cost_micro_usd" IS NULL);
--> statement-breakpoint
INSERT INTO "limit_events" ("run_id", "seq", "provider_account_id", "at", "reset_at")
SELECT e."run_id", e."run_seq", r."provider_account_id", (e."payload"->>'at')::timestamptz,
	(e."payload"->'payload'->>'resetAt')::timestamptz
FROM "events" e
JOIN "runs" r ON r."id" = e."run_id"
WHERE e."type" = 'run.event' AND e."payload"->>'type' = 'rate_limited'
ON CONFLICT DO NOTHING;
