import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Raw bytes (Postgres `bytea`, a Buffer in Node). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/** `timestamptz` read and written as a Date, like `events.at`. */
const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/**
 * The append-only event log (docs/03 §4): every state change the server publishes, in order.
 * `seq` grows by one per event with no gaps. Run events also keep their own (runId, seq), so a
 * runner that replays buffered events after a reconnect never writes one twice.
 */
export const events = pgTable(
  "events",
  {
    seq: bigint("seq", { mode: "number" }).primaryKey(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    at: timestamp("at", { withTimezone: true, mode: "date" })
      .notNull()
      .default(sql`clock_timestamp()`),
    runId: uuid("run_id"),
    runSeq: integer("run_seq"),
  },
  (table) => [
    uniqueIndex("events_run_id_run_seq_key").on(table.runId, table.runSeq),
    check(
      "events_run_ref",
      sql`(${table.type} = 'run.event') = (${table.runId} IS NOT NULL AND ${table.runSeq} IS NOT NULL)`,
    ),
  ],
);

/**
 * One row holding the last `seq` handed out. Appends lock it until they commit, so events
 * become visible in `seq` order and a rolled-back append leaves no gap.
 */
export const eventLogHead = pgTable(
  "event_log_head",
  {
    id: smallint("id").primaryKey().default(1),
    seq: bigint("seq", { mode: "number" }).notNull(),
  },
  (table) => [check("event_log_head_single_row", sql`${table.id} = 1`)],
);

/**
 * Values the server must read back but never store in plain text (docs/14 §3): TOTP secrets
 * and code host tokens. AES-256-GCM under the server secret key; see `auth/secrets.ts`.
 */
export const secrets = pgTable(
  "secrets",
  {
    id: uuid("id").primaryKey(),
    purpose: text("purpose").notNull(),
    /** Which server key encrypted it: the first 16 hex characters of SHA-256(key). */
    keyId: text("key_id").notNull(),
    nonce: bytea("nonce").notNull(),
    /** Ciphertext with the 16-byte GCM tag appended. */
    ciphertext: bytea("ciphertext").notNull(),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    check("secrets_purpose", sql`${table.purpose} IN ('totp', 'totp_pending', 'code_host')`),
  ],
);

/**
 * The single owner (`OwnerRecord` in @diwan/contracts): one row, like `event_log_head`.
 * Passkeys and recovery codes live in their own tables.
 */
export const owner = pgTable(
  "owner",
  {
    id: smallint("id").primaryKey().default(1),
    ownerId: uuid("owner_id").notNull().unique(),
    fullName: text("full_name").notNull(),
    preferredName: text("preferred_name").notNull(),
    email: text("email").notNull(),
    timezone: text("timezone").notNull(),
    workingHours: jsonb("working_hours").notNull(),
    updatePreference: text("update_preference").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Confirmed TOTP secret; null while two-step sign-in is off. */
    totpSecretRef: uuid("totp_secret_ref").references(() => secrets.id),
    totpConfirmedAt: timestamptz("totp_confirmed_at"),
    totpLastUsedStep: bigint("totp_last_used_step", { mode: "number" }),
    /** Secret of an enrolment started but not yet confirmed with a code. */
    totpPendingSecretRef: uuid("totp_pending_secret_ref").references(() => secrets.id),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockCount: integer("lock_count").notNull().default(0),
    lockedUntil: timestamptz("locked_until"),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    check("owner_single_row", sql`${table.id} = 1`),
    check(
      "owner_update_preference",
      sql`${table.updatePreference} IN ('needs_me_only', 'balanced', 'everything')`,
    ),
    check(
      "owner_totp_confirmed",
      sql`(${table.totpSecretRef} IS NULL) = (${table.totpConfirmedAt} IS NULL)`,
    ),
    check("owner_failed_attempts", sql`${table.failedAttempts} >= 0 AND ${table.lockCount} >= 0`),
  ],
);

/** Devices the owner signs in on (`DeviceRecord`). */
export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    platform: text("platform").notNull(),
    locale: text("locale").notNull(),
    /** SHA-256 hex of the device key. */
    keyHash: text("key_hash").notNull().unique(),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    lastSeenAt: timestamptz("last_seen_at").notNull(),
    confirmedAt: timestamptz("confirmed_at"),
    revokedAt: timestamptz("revoked_at"),
  },
  (table) => [check("devices_platform", sql`${table.platform} IN ('macos', 'ios', 'web', 'cli')`)],
);

/** Signed-in sessions (`SessionRecord`). Tokens are stored as SHA-256 hex only. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    accessTokenHash: text("access_token_hash").notNull().unique(),
    accessExpiresAt: timestamptz("access_expires_at").notNull(),
    refreshTokenHash: text("refresh_token_hash").notNull().unique(),
    previousRefreshTokenHash: text("previous_refresh_token_hash"),
    refreshedAt: timestamptz("refreshed_at").notNull(),
    authenticatedAt: timestamptz("authenticated_at").notNull(),
    lastActiveAt: timestamptz("last_active_at").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    idleLockMinutes: integer("idle_lock_minutes").notNull(),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    revokedAt: timestamptz("revoked_at"),
  },
  (table) => [
    index("sessions_previous_refresh_token_hash_idx").on(table.previousRefreshTokenHash),
    index("sessions_device_id_idx").on(table.deviceId),
    check("sessions_idle_lock_minutes", sql`${table.idleLockMinutes} > 0`),
  ],
);

/** WebAuthn credentials (`Passkey`): public material only. */
export const passkeys = pgTable(
  "passkeys",
  {
    /** Credential id, base64url. */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    /** COSE public key, base64url. */
    publicKey: text("public_key").notNull(),
    counter: bigint("counter", { mode: "number" }).notNull().default(0),
    transports: text("transports")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    deviceId: uuid("device_id").references(() => devices.id, { onDelete: "set null" }),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    lastUsedAt: timestamptz("last_used_at"),
  },
  (table) => [
    check("passkeys_device_type", sql`${table.deviceType} IN ('singleDevice', 'multiDevice')`),
    check("passkeys_counter", sql`${table.counter} >= 0`),
  ],
);

/** One-time recovery codes, stored as hashes. */
export const recoveryCodes = pgTable("recovery_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  hash: text("hash").notNull().unique(),
  usedAt: timestamptz("used_at"),
  createdAt: timestamptz("created_at")
    .notNull()
    .default(sql`clock_timestamp()`),
});

/** Outstanding WebAuthn challenges; each is used once, before it expires. */
export const webauthnChallenges = pgTable(
  "webauthn_challenges",
  {
    id: uuid("id").primaryKey(),
    purpose: text("purpose").notNull(),
    challenge: text("challenge").notNull(),
    /** The session an unlock or register challenge belongs to; null for sign-in. */
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "cascade" }),
    expiresAt: timestamptz("expires_at").notNull(),
    usedAt: timestamptz("used_at"),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    index("webauthn_challenges_expires_at_idx").on(table.expiresAt),
    check(
      "webauthn_challenges_purpose",
      sql`${table.purpose} IN ('register', 'sign_in', 'unlock')`,
    ),
  ],
);

/**
 * Machines that run agents (`Runner`). A runner proves who it is with an Ed25519 signature; the
 * server keeps only the public key (docs/14 §3a, ADR-0015). `tools`, `adapters` and the rest come
 * from the runner's latest hello or scan.
 */
export const runners = pgTable(
  "runners",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    os: text("os").notNull(),
    /** Ed25519 public key, SPKI DER in base64url. */
    publicKey: text("public_key").notNull(),
    homeFolder: text("home_folder").notNull(),
    tools: jsonb("tools")
      .notNull()
      .default(sql`'[]'::jsonb`),
    adapters: jsonb("adapters")
      .notNull()
      .default(sql`'[]'::jsonb`),
    maxConcurrency: integer("max_concurrency").notNull().default(1),
    runnerVersion: text("runner_version"),
    state: text("state").notNull().default("offline"),
    lastHeartbeatAt: timestamptz("last_heartbeat_at"),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    revokedAt: timestamptz("revoked_at"),
  },
  (table) => [
    check("runners_os", sql`${table.os} IN ('macos', 'linux', 'windows')`),
    check("runners_state", sql`${table.state} IN ('online', 'offline', 'draining')`),
    check("runners_max_concurrency", sql`${table.maxConcurrency} > 0`),
  ],
);

/** One-time tokens that let one new machine enroll. SHA-256 hex only; 15 minutes; used once. */
export const runnerEnrollments = pgTable(
  "runner_enrollments",
  {
    id: uuid("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamptz("expires_at").notNull(),
    /** The device whose session created it. */
    deviceId: uuid("device_id").references(() => devices.id, { onDelete: "set null" }),
    usedAt: timestamptz("used_at"),
    runnerId: uuid("runner_id").references(() => runners.id, { onDelete: "set null" }),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [index("runner_enrollments_expires_at_idx").on(table.expiresAt)],
);

/**
 * Connect nonces already accepted, kept until their signed time leaves the acceptance window, so
 * a captured signed upgrade cannot be replayed. A row is written only after its signature checks.
 */
export const runnerConnectNonces = pgTable(
  "runner_connect_nonces",
  {
    runnerId: uuid("runner_id")
      .notNull()
      .references(() => runners.id, { onDelete: "cascade" }),
    nonce: text("nonce").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.runnerId, table.nonce] }),
    index("runner_connect_nonces_expires_at_idx").on(table.expiresAt),
  ],
);

/**
 * Provider accounts (`ProviderAccountRecord`). Implicit `localCli` accounts belong to one runner
 * and one tool; `secret_ref` never holds a secret.
 */
export const providerAccounts = pgTable(
  "provider_accounts",
  {
    id: uuid("id").primaryKey(),
    provider: text("provider").notNull(),
    kind: text("kind").notNull(),
    label: text("label").notNull(),
    state: text("state").notNull(),
    resetAt: timestamptz("reset_at"),
    limits: jsonb("limits")
      .notNull()
      .default(sql`'[]'::jsonb`),
    secretRef: text("secret_ref").notNull(),
    runnerId: uuid("runner_id").references(() => runners.id, { onDelete: "cascade" }),
    /** The scanned tool behind a `localCli` account (`claude-code`). */
    tool: text("tool"),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    uniqueIndex("provider_accounts_runner_tool_key").on(table.runnerId, table.tool),
    check("provider_accounts_kind", sql`${table.kind} IN ('subscription', 'apiKey', 'localCli')`),
    check(
      "provider_accounts_state",
      sql`${table.state} IN ('active', 'cooling', 'exhausted', 'disabled', 'error')`,
    ),
    check(
      "provider_accounts_local_cli",
      sql`(${table.kind} = 'localCli') = (${table.runnerId} IS NOT NULL AND ${table.tool} IS NOT NULL)`,
    ),
  ],
);

/**
 * Which runner each run was dispatched to. A runner may only publish events for its own runs.
 */
export const runnerRuns = pgTable(
  "runner_runs",
  {
    runId: uuid("run_id").primaryKey(),
    runnerId: uuid("runner_id")
      .notNull()
      .references(() => runners.id, { onDelete: "cascade" }),
    adapter: text("adapter").notNull(),
    createdAt: timestamptz("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    /** Set when the run's `finished` event is stored. */
    endedAt: timestamptz("ended_at"),
  },
  (table) => [index("runner_runs_runner_id_idx").on(table.runnerId)],
);
