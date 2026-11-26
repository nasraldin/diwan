import type { IncomingHttpHeaders } from "node:http";

import { REAUTH_WINDOW_MINUTES, type RouteAuth, type SessionRecord } from "@repo/contracts";
import type { FastifyInstance } from "fastify";

import { sendUnauthorized } from "../http/errors.js";
import { type SessionService, sessionState } from "./sessions.js";

/** Who is calling, set by the auth hook on every non-public request. */
export interface RequestAuth {
  session: SessionRecord;
  deviceId: string;
  /** The rule already checked by the hook, rechecked under locks before protected writes. */
  access: RouteAccess;
}

declare module "fastify" {
  interface FastifyRequest {
    /** The caller's session; set on every request to a `session` or `owner` route. */
    auth: RequestAuth | undefined;
  }
  interface FastifyContextConfig {
    /** From the route's contract; a route without it (404s included) needs `owner`. */
    auth?: RouteAuth;
    /** False for requests that must not hold off the idle lock (polling, the stream). */
    activity?: boolean;
    /** The route changes sign-in credentials (`STEP_UP_OPERATIONS`). */
    stepUp?: boolean;
  }
}

/** What the hook needs to know about a route. */
export interface RouteAccess {
  auth: RouteAuth;
  stepUp: boolean;
}

export type AccessDecision = "ok" | "unauthorized" | "session_locked" | "reauth_required";

const MINUTE = 60_000;

/**
 * The one access rule, as a pure function. A public route lets anyone in. Otherwise the session
 * must exist, be live and have an unexpired access token (`unauthorized`). An `owner` route also
 * needs it unlocked (`session_locked`), and a step-up route a sign-in or unlock in the last
 * {@link REAUTH_WINDOW_MINUTES} minutes (`reauth_required`). Locked comes first: unlocking also
 * re-authenticates.
 */
export function decideAccess(
  session: SessionRecord | null,
  now: Date,
  route: RouteAccess,
): AccessDecision {
  if (route.auth === "public") return "ok";
  if (session === null || now.getTime() >= new Date(session.accessExpiresAt).getTime()) {
    return "unauthorized";
  }
  const state = sessionState(session, now);
  if (state === "ended") return "unauthorized";
  if (route.auth === "session") return "ok";
  if (state === "locked") return "session_locked";
  if (
    route.stepUp &&
    now.getTime() - new Date(session.authenticatedAt).getTime() > REAUTH_WINDOW_MINUTES * MINUTE
  ) {
    return "reauth_required";
  }
  return "ok";
}

const BEARER = /^Bearer +(\S+)$/i;
const PROTOCOL_PREFIX = "studio.bearer.";

/**
 * The bearer token of a request: `Authorization: Bearer <token>`, or on a WebSocket upgrade
 * (browsers cannot set headers there) the subprotocol `studio.bearer.<token>`.
 */
export function bearerToken(headers: IncomingHttpHeaders): string | undefined {
  const authorization = headers.authorization;
  if (authorization !== undefined) return BEARER.exec(authorization.trim())?.[1];
  const protocols = headers["sec-websocket-protocol"];
  if (headers.upgrade?.toLowerCase() !== "websocket" || protocols === undefined) return undefined;
  for (const protocol of protocols.split(",")) {
    const value = protocol.trim();
    if (value.startsWith(PROTOCOL_PREFIX)) return value.slice(PROTOCOL_PREFIX.length);
  }
  return undefined;
}

/** The subprotocol the server answers on the event stream; the token-bearing one never is. */
export const STREAM_PROTOCOL = "studio";

/** For @fastify/websocket: select `studio` when offered, never echo `studio.bearer.*`. */
export function selectStreamProtocol(protocols: Set<string>): string | false {
  return protocols.has(STREAM_PROTOCOL) ? STREAM_PROTOCOL : false;
}

export interface AuthHookOptions {
  sessions: SessionService;
}

/**
 * Checks every request before its handler or WebSocket upgrade runs (docs/14). Register after
 * the request guard, so a refused Origin or Host is 403 whether or not a token came with it.
 */
export function registerAuth(app: FastifyInstance, { sessions }: AuthHookOptions): void {
  app.decorateRequest("auth", undefined);
  app.addHook("onRequest", async (request, reply) => {
    const config = request.routeOptions.config;
    const auth = config.auth ?? "owner";
    if (auth === "public") return undefined;
    const token = bearerToken(request.headers);
    const found = token === undefined ? null : await sessions.authenticate(token);
    const access = { auth, stepUp: config.stepUp === true };
    const decision = decideAccess(found?.session ?? null, sessions.now(), access);
    if (decision !== "ok" || found === null) {
      return sendUnauthorized(reply, decision === "ok" ? "unauthorized" : decision);
    }
    request.auth = { session: found.session, deviceId: found.session.deviceId, access };
    if (auth === "owner" && config.activity !== false)
      await sessions.touch(found.session.id, found.session.lastActiveAt);
    return undefined;
  });
}
