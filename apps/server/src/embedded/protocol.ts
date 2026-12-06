import { z } from "zod";

import { LogLevel } from "../config.js";

/**
 * The messages between the desktop app's control plane and the API server it runs as a child
 * process (`@diwan/server/embedded`), over the Node IPC channel. The server runs in its own
 * Node.js process because Electron's runtime (BoringSSL) has no argon2 (docs/03 §2.1 Modes).
 * The secret key travels over the channel, never through argv, the environment or a file.
 */
export const EmbeddedStart = z.object({
  type: z.literal("start"),
  databaseUrl: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Loopback only: the embedded server is for this Mac. */
  host: z.enum(["127.0.0.1", "::1"]),
  port: z.number().int().min(0).max(65_535),
  logLevel: LogLevel,
  /** Base64 of the 32-byte server secret key. */
  secretKey: z.base64(),
  allowedOrigins: z.array(z.url()).default([]),
  webauthn: z.object({ rpId: z.string().min(1), origins: z.array(z.url()) }).optional(),
});
export type EmbeddedStart = z.infer<typeof EmbeddedStart>;
export type EmbeddedStartInput = z.input<typeof EmbeddedStart>;

export const EmbeddedParentMessage = z.discriminatedUnion("type", [
  EmbeddedStart,
  z.object({ type: z.literal("stop") }),
]);
export type EmbeddedParentMessage = z.infer<typeof EmbeddedParentMessage>;

/** Why the embedded server could not start. */
export const EmbeddedFailure = z.enum([
  /** The port is taken; the parent picks another one. */
  "port_in_use",
  /** The database refused or dropped the connection, or migrations failed. */
  "database_unavailable",
  /** The start message was not valid. */
  "bad_start",
  "start_failed",
]);
export type EmbeddedFailure = z.infer<typeof EmbeddedFailure>;

export const EmbeddedChildMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("listening"), url: z.url() }),
  /** The first-run setup code (docs/14 §3), for the app window. Never logged. */
  z.object({ type: z.literal("setup_code"), code: z.string(), expiresAt: z.iso.datetime() }),
  /** Error type and code only: messages can quote values. */
  z.object({
    type: z.literal("failed"),
    reason: EmbeddedFailure,
    errorType: z.string().optional(),
    errorCode: z.string().optional(),
  }),
]);
export type EmbeddedChildMessage = z.infer<typeof EmbeddedChildMessage>;
