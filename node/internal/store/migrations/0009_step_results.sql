-- DIW-968: one row per step invocation that has done its work, keyed by the invocation's
-- idempotency key (flows.Call.Key). A step writes its business rows and this row in one
-- transaction (flows.Once), so running it again after a failure or a restart changes nothing.
CREATE TABLE "step_results" (
	"key" text PRIMARY KEY NOT NULL,
	"step" text NOT NULL,
	"result" bytea DEFAULT '\x'::bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "step_results_key" CHECK (char_length("step_results"."key") BETWEEN 1 AND 512),
	CONSTRAINT "step_results_step" CHECK (char_length("step_results"."step") BETWEEN 1 AND 200)
);
