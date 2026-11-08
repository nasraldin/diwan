import type { IncomingHttpHeaders } from "node:http";

import {
  type RouteBody,
  type RouteDefinition,
  type RouteParams,
  type RouteQuery,
  type RouteReply,
  STEP_UP_OPERATIONS,
} from "@diwan/contracts";
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest, FastifySchema } from "fastify";

import type { RequestAuth } from "../auth/hook.js";
import { isLoopback } from "../host.js";

/** What a handler receives: request parts already validated and parsed by the contract. */
export interface RouteRequest<R extends RouteDefinition> {
  query: RouteQuery<R>;
  params: RouteParams<R>;
  body: RouteBody<R>;
  log: FastifyBaseLogger;
  /** The caller's session; set for `session` and `owner` routes. */
  auth: RequestAuth | undefined;
  headers: IncomingHttpHeaders;
  /** The request came from this machine directly, not through a proxy (see {@link isLocalRequest}). */
  local: boolean;
}

export interface RouteOptions {
  /** False when the request must not count as activity for the idle lock (polling). */
  activity?: boolean;
}

/** Headers a reverse proxy (Tailscale serve, nginx) adds: such a request is not local. */
const PROXY_HEADERS = ["x-forwarded-for", "forwarded", "x-real-ip", "tailscale-user-login"];

/**
 * True when the request comes from a loopback address and no proxy forwarded it. Tailscale
 * serve and other proxies connect from loopback, so their headers rule it out.
 */
export function isLocalRequest(request: FastifyRequest): boolean {
  return (
    isLoopback(request.socket.remoteAddress ?? "") &&
    PROXY_HEADERS.every((header) => request.headers[header] === undefined)
  );
}

const STEP_UP: ReadonlySet<string> = new Set(STEP_UP_OPERATIONS);

/**
 * A status the route documents, with a body that status's schema accepts, and any response
 * headers to set (e.g. `Retry-After`).
 */
export type RouteResult<R extends RouteDefinition> = {
  [S in keyof R["responses"] & number]: {
    status: S;
    body: RouteReply<R, S>;
    headers?: Record<string, string>;
  };
}[keyof R["responses"] & number];

export type RouteHandler<R extends RouteDefinition> = (
  request: RouteRequest<R>,
) => Promise<RouteResult<R>>;

/** OpenAPI `{name}` path parameters become Fastify `:name`. */
const fastifyPath = (path: string) => path.replace(/\{([A-Za-z]+)\}/g, ":$1");

/**
 * Registers a `@diwan/contracts` route: the same schemas validate the request, type the
 * handler and serialise the response, and the OpenAPI document publishes them.
 */
export function registerRoute<R extends RouteDefinition>(
  app: FastifyInstance,
  route: R,
  handler: NoInfer<RouteHandler<R>>,
  options: RouteOptions = {},
): void {
  const response = Object.fromEntries(
    Object.entries(route.responses).map(([status, spec]) => [status, spec.schema]),
  );
  const schema: FastifySchema = {
    ...(route.query === undefined ? {} : { querystring: route.query }),
    ...(route.params === undefined ? {} : { params: route.params }),
    ...(route.body === undefined ? {} : { body: route.body }),
    response,
  };
  app.route({
    method: route.method,
    url: fastifyPath(route.path),
    schema,
    // Read by the auth hook (auth/hook.ts) before anything else runs.
    config: {
      auth: route.auth,
      activity: options.activity ?? true,
      stepUp: STEP_UP.has(route.operationId),
    },
    handler: async (request, reply) => {
      const result = await handler({
        query: request.query as RouteQuery<R>,
        params: request.params as RouteParams<R>,
        body: request.body as RouteBody<R>,
        log: request.log,
        auth: request.auth,
        headers: request.headers,
        local: isLocalRequest(request),
      });
      // Plain types here: the serializer compiler checks the body against this status's schema.
      const status: number = result.status;
      const body: unknown = result.body;
      if (result.headers !== undefined) void reply.headers(result.headers);
      return reply.code(status).send(body);
    },
  });
}
