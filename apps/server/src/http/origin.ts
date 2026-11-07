import { isIP } from "node:net";

import type { FastifyInstance, FastifyReply } from "fastify";

import { sendError } from "./errors.js";

export interface RequestGuardOptions {
  /** The interface the server listens on. */
  host: string;
  /** Web origins allowed to call the API (`Origin` header), e.g. the web app. Native clients send none. */
  allowedOrigins: readonly string[];
  /** Extra names clients may use in `Host`, e.g. the Tailscale address and MagicDNS name. */
  allowedHosts: readonly string[];
}

/** Listen addresses that mean "every interface": they name no host a client would use. */
const WILDCARD = new Set(["0.0.0.0", "::", "[::]"]);

/** Lower-cased host name of a `Host` header or URL host, brackets removed (`[::1]:4310` → `::1`). */
export function hostName(header: string): string {
  const value = header.trim().toLowerCase();
  if (value.startsWith("[")) return value.slice(1, value.indexOf("]"));
  // A bare IPv6 address (no port) has several colons.
  if (isIP(value) === 6) return value;
  return value.split(":")[0] ?? "";
}

/** `localhost`, any 127.0.0.0/8 address, `::1`, or an IPv4-mapped loopback (`::ffff:127.0.0.1`). */
export function isLoopback(name: string): boolean {
  if (name === "localhost" || name === "::1") return true;
  const v4 = name.startsWith("::ffff:") ? name.slice("::ffff:".length) : name;
  return isIP(v4) === 4 && v4.startsWith("127.");
}

/**
 * Refuses requests a web page could make behind the owner's back (docs/14):
 * - an `Origin` that is not allowed: browsers send it on every cross-site request and on every
 *   WebSocket, which CORS does not protect, so a page cannot read the event stream;
 * - a `Host` the server was not told about (DNS rebinding). Loopback names always pass; so do
 *   the listen address (unless it is a wildcard), the hosts of allowed origins and
 *   `allowedHosts`. A server listening on every interface therefore needs `allowedHosts`.
 * Native clients (desktop main process, iOS, CLI, runners) send no `Origin` and pass.
 */
export function registerRequestGuard(app: FastifyInstance, options: RequestGuardOptions): void {
  const origins = new Set(options.allowedOrigins);
  const hosts = new Set(options.allowedHosts.map(hostName));
  const listen = hostName(options.host);
  if (!WILDCARD.has(options.host) && !WILDCARD.has(listen)) hosts.add(listen);
  for (const origin of options.allowedOrigins) hosts.add(hostName(new URL(origin).host));

  const refuse = (reply: FastifyReply) => sendError(reply, 403, "forbidden");
  app.addHook("onRequest", async (request, reply) => {
    const origin = request.headers.origin;
    if (origin !== undefined && !origins.has(origin)) {
      request.log.warn({ origin }, "refused request from a web origin");
      return refuse(reply);
    }
    const header = request.headers.host;
    const name = header === undefined ? "" : hostName(header);
    if (!isLoopback(name) && !hosts.has(name)) {
      request.log.warn(
        { host: header },
        "refused request for a host name the server does not serve",
      );
      return refuse(reply);
    }
    return undefined;
  });
}
