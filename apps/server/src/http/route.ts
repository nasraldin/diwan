import type {
  RouteBody,
  RouteDefinition,
  RouteParams,
  RouteQuery,
  RouteReply,
} from "@diwan/contracts";
import type { FastifyBaseLogger, FastifyInstance, FastifySchema } from "fastify";

/** What a handler receives: request parts already validated and parsed by the contract. */
export interface RouteRequest<R extends RouteDefinition> {
  query: RouteQuery<R>;
  params: RouteParams<R>;
  body: RouteBody<R>;
  log: FastifyBaseLogger;
}

/** A status the route documents, with a body that status's schema accepts. */
export type RouteResult<R extends RouteDefinition> = {
  [S in keyof R["responses"] & number]: { status: S; body: RouteReply<R, S> };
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
    handler: async (request, reply) => {
      const result = await handler({
        query: request.query as RouteQuery<R>,
        params: request.params as RouteParams<R>,
        body: request.body as RouteBody<R>,
        log: request.log,
      });
      // Plain types here: the serializer compiler checks the body against this status's schema.
      const status: number = result.status;
      const body: unknown = result.body;
      return reply.code(status).send(body);
    },
  });
}
