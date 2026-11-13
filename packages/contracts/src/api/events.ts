import { z } from "zod";

import { DomainEvent } from "../events/domain-events.js";
import { publish } from "../registry.js";
import { ApiError } from "./errors.js";
import { guardForbidden } from "./responses.js";
import { defineRoute } from "./route.js";

/** Position in the server's event log. Grows by one per event, with no gaps. */
export const EventSeq = z.int().nonnegative();

// Query values arrive as text; coerce keeps the integer bounds in the published schema.
const after = z.coerce
  .number()
  .int()
  .nonnegative()
  .default(0)
  .describe("Return events with seq greater than this (the last seq the client has seen)");

export const ListEventsQuery = z.object({
  after,
  limit: z.coerce.number().int().min(1).max(500).default(100).describe("At most this many events"),
});
export type ListEventsQuery = z.output<typeof ListEventsQuery>;

/** A page of the event log, oldest first. */
export const EventPage = publish(
  z.object({
    events: z.array(DomainEvent),
    lastSeq: EventSeq.describe(
      "seq of the last event in this page, or `after` when empty; pass it as `after` next",
    ),
    hasMore: z.boolean().describe("More events follow; fetch again straight away"),
  }),
  "EventPage",
);
export type EventPage = z.infer<typeof EventPage>;

export const listEvents = defineRoute({
  operationId: "listEvents",
  method: "GET",
  path: "/v1/events",
  summary: "Read the event log",
  description:
    "Events after a seq, oldest first. Clients that cannot hold a WebSocket open (iOS in the background) catch up with this.",
  tags: ["events"],
  auth: "owner",
  query: ListEventsQuery,
  responses: {
    200: { description: "A page of events", schema: EventPage },
    400: { description: "Invalid query", schema: ApiError },
    ...guardForbidden,
    401: {
      description:
        "No valid session (unauthorized), or the session is idle-locked (session_locked)",
      schema: ApiError,
    },
    409: {
      description: "`after` is past the end of the log (cursor_ahead): read again from 0",
      schema: ApiError,
    },
    503: { description: "Database unavailable", schema: ApiError },
    500: { description: "Server fault", schema: ApiError },
  },
});

/**
 * Live event stream, `GET /v1/events/stream?after=<seq>` upgraded to a WebSocket (docs/03 §2.1).
 * The server sends every event after `after` in order, then `caught_up`, then each new event as
 * it is written. Each text message is one {@link EventStreamFrame}. To resume after a
 * disconnect, reconnect with the last seq received. A cursor past the end of the log is refused
 * before the upgrade with 409 `cursor_ahead` (the log was restored or reset): start again from 0. OpenAPI cannot describe WebSockets, so the
 * route is not in `paths`; the frame schemas are published.
 */
export const eventStream = {
  path: "/v1/events/stream",
  query: z.object({ after }),
} as const;
export type EventStreamQuery = z.output<typeof eventStream.query>;

/**
 * WebSocket close codes the server uses on /v1/events/stream when a session stops being valid.
 * `sessionEnded`: revoked, expired or signed out; sign in again. `sessionLocked`: idle-locked;
 * unlock, then reconnect with the last seq received.
 */
export const StreamCloseCode = { sessionEnded: 4401, sessionLocked: 4423 } as const;
export type StreamCloseCode = (typeof StreamCloseCode)[keyof typeof StreamCloseCode];

export const EventStreamFrame = publish(
  z.discriminatedUnion("kind", [
    publish(z.object({ kind: z.literal("event"), event: DomainEvent }), "EventStreamFrameEvent"),
    publish(
      z.object({
        kind: z.literal("caught_up"),
        lastSeq: EventSeq.describe("Every event up to this seq has been sent"),
      }),
      "EventStreamFrameCaughtUp",
    ),
  ]),
  "EventStreamFrame",
  { description: "One WebSocket message on /v1/events/stream" },
);
export type EventStreamFrame = z.infer<typeof EventStreamFrame>;
