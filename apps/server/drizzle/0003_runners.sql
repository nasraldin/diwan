CREATE TABLE "provider_accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"state" text NOT NULL,
	"reset_at" timestamp with time zone,
	"limits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"secret_ref" text NOT NULL,
	"runner_id" uuid,
	"tool" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "provider_accounts_kind" CHECK ("provider_accounts"."kind" IN ('subscription', 'apiKey', 'localCli')),
	CONSTRAINT "provider_accounts_state" CHECK ("provider_accounts"."state" IN ('active', 'cooling', 'exhausted', 'disabled', 'error')),
	CONSTRAINT "provider_accounts_local_cli" CHECK (("provider_accounts"."kind" = 'localCli') = ("provider_accounts"."runner_id" IS NOT NULL AND "provider_accounts"."tool" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "runner_connect_nonces" (
	"runner_id" uuid NOT NULL,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "runner_connect_nonces_runner_id_nonce_pk" PRIMARY KEY("runner_id","nonce")
);
--> statement-breakpoint
CREATE TABLE "runner_enrollments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"device_id" uuid,
	"used_at" timestamp with time zone,
	"runner_id" uuid,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "runner_enrollments_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "runner_runs" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"runner_id" uuid NOT NULL,
	"adapter" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "runners" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"os" text NOT NULL,
	"public_key" text NOT NULL,
	"home_folder" text NOT NULL,
	"tools" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"adapters" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"max_concurrency" integer DEFAULT 1 NOT NULL,
	"runner_version" text,
	"state" text DEFAULT 'offline' NOT NULL,
	"last_heartbeat_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "runners_os" CHECK ("runners"."os" IN ('macos', 'linux', 'windows')),
	CONSTRAINT "runners_state" CHECK ("runners"."state" IN ('online', 'offline', 'draining')),
	CONSTRAINT "runners_max_concurrency" CHECK ("runners"."max_concurrency" > 0)
);
--> statement-breakpoint
ALTER TABLE "provider_accounts" ADD CONSTRAINT "provider_accounts_runner_id_runners_id_fk" FOREIGN KEY ("runner_id") REFERENCES "public"."runners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runner_connect_nonces" ADD CONSTRAINT "runner_connect_nonces_runner_id_runners_id_fk" FOREIGN KEY ("runner_id") REFERENCES "public"."runners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runner_enrollments" ADD CONSTRAINT "runner_enrollments_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runner_enrollments" ADD CONSTRAINT "runner_enrollments_runner_id_runners_id_fk" FOREIGN KEY ("runner_id") REFERENCES "public"."runners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runner_runs" ADD CONSTRAINT "runner_runs_runner_id_runners_id_fk" FOREIGN KEY ("runner_id") REFERENCES "public"."runners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_accounts_runner_tool_key" ON "provider_accounts" USING btree ("runner_id","tool");--> statement-breakpoint
CREATE INDEX "runner_connect_nonces_expires_at_idx" ON "runner_connect_nonces" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "runner_enrollments_expires_at_idx" ON "runner_enrollments" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "runner_runs_runner_id_idx" ON "runner_runs" USING btree ("runner_id");