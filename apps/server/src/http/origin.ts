import type { FastifyInstance, FastifyReply } from "fastify";

import { sendError } from "./errors.js";

export interface RequestGuardOptions {
  /** The interface the server listens on. */
  host: string;
  /** Web origins allowed to call the API (`Origin` header), e.g. the web app. Native clients send none. */
  allowedOrigins: readonly string[];
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Host name of a `Host` header (`127.0.0.1:4310` → `127.0.0.1`, `[::1]:4310` → `[::1]`). */
function hostName(header: string): string {
  if (header.startsWith("[")) return header.slice(0, header.indexOf("]") + 1);
  return header.split(":")[0] ?? "";
}

/**
 * Refuses requests a web page could make behind the owner's back (docs/14):
 * - an `Origin` that is not allowed: browsers send it on every cross-site request and on every
 *   WebSocket, which CORS does not protect, so a page cannot read the event stream;
 * - when listening on loopback, a `Host` that is not loopback (DNS rebinding).
 * Native clients (desktop main process, iOS, CLI, runners) send no `Origin` and pass.
 */
export function registerRequestGuard(app: FastifyInstance, options: RequestGuardOptions): void {
  const origins = new Set(options.allowedOrigins);
  const loopbackOnly = LOOPBACK.has(options.host);
  const refuse = (reply: FastifyReply) => sendError(reply, 403, "forbidden");
  app.addHook("onRequest", async (request, reply) => {
    const origin = request.headers.origin;
    if (origin !== undefined && !origins.has(origin)) {
      request.log.warn({ origin }, "refused request from a web origin");
      return refuse(reply);
    }
    const host = request.headers.host;
    if (loopbackOnly && (host === undefined || !LOOPBACK.has(hostName(host)))) {
      request.log.warn({ host }, "refused request for a non-loopback host name");
      return refuse(reply);
    }
    return undefined;
  });
}
