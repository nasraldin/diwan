import { z } from "zod";

import { apiRegistry } from "../registry.js";
import { ApiError } from "./errors.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Who may call a route. `public`: anyone (health, sign-in). `session`: a signed-in session,
 * even one that is idle-locked (unlock, sign-out). `owner`: an unlocked session.
 */
export type RouteAuth = "public" | "session" | "owner";
const ROUTE_AUTH: readonly RouteAuth[] = ["public", "session", "owner"];

/** One documented response: the HTTP status maps to a published schema. */
export interface ResponseSpec<S extends z.ZodType = z.ZodType> {
  description: string;
  schema: S;
  /** Response headers the client may read (`Retry-After`), published in OpenAPI. */
  headers?: Readonly<Record<string, { description: string; schema: z.ZodType }>>;
}

/**
 * One HTTP endpoint. The server registers it from this definition and validates against these
 * schemas; the OpenAPI document publishes it under `paths`. One source for both.
 */
export interface RouteDefinition<
  Query extends z.ZodObject | undefined = z.ZodObject | undefined,
  Params extends z.ZodObject | undefined = z.ZodObject | undefined,
  Body extends z.ZodType | undefined = z.ZodType | undefined,
  Responses extends Readonly<Record<number, ResponseSpec>> = Readonly<Record<number, ResponseSpec>>,
> {
  /** Name of the operation in generated clients (`listEvents` → Swift `client.listEvents`). */
  operationId: string;
  method: HttpMethod;
  /** OpenAPI path template, `/v1/…`, with `{name}` for path parameters. */
  path: string;
  summary: string;
  description?: string;
  tags: readonly string[];
  /** Non-public routes must document a 401 `ApiError`, and publish bearer security. */
  auth: RouteAuth;
  query?: Query;
  params?: Params;
  /** Request body; must be a published schema. */
  body?: Body;
  /** Success and expected statuses; every schema must be a published component. */
  responses: Responses;
}

const OPERATION_ID = /^[a-z][A-Za-z]+$/;
const PATH = /^\/v\d+(\/([a-z][a-z-]*|\{[a-z][A-Za-z]*\}))+$/;

const isPublished = (schema: z.ZodType): boolean => apiRegistry.get(schema) !== undefined;
const isStrictObject = (schema: z.ZodType): boolean =>
  schema instanceof z.ZodObject && schema.def.catchall instanceof z.ZodNever;

/**
 * Checks a route and returns it unchanged. Bodies and responses must be published components:
 * server-only `*Record` schemas are never published, so no route can return one (docs/04 §5).
 * A route that needs a session must document its 401 `ApiError`, and every route the request
 * guard's 403.
 */
export function defineRoute<const R extends RouteDefinition>(route: R): R {
  const where = `${route.method} ${route.path}`;
  if (!OPERATION_ID.test(route.operationId)) {
    throw new Error(`${where}: operationId "${route.operationId}" must be lowerCamelCase`);
  }
  if (!PATH.test(route.path)) throw new Error(`${where}: path must look like /v1/name/{id}`);

  const templated = [...route.path.matchAll(/\{([A-Za-z]+)\}/g)].map((match) => match[1]);
  const declared = Object.keys(route.params?.shape ?? {});
  if (templated.join() !== declared.join()) {
    throw new Error(
      `${where}: path parameters {${templated.join()}} ≠ params {${declared.join()}}`,
    );
  }
  if (route.body !== undefined && !isPublished(route.body)) {
    throw new Error(`${where}: the request body must be a published schema`);
  }
  // A key the server does not know is refused (400), never dropped: a misspelt optional field
  // would otherwise become its default without a word (docs/04 §5).
  if (route.body !== undefined && !isStrictObject(route.body)) {
    throw new Error(`${where}: the request body must be a strict object (z.strictObject)`);
  }
  const statuses = Object.keys(route.responses);
  if (statuses.length === 0) throw new Error(`${where}: no responses`);
  for (const status of statuses) {
    const spec = route.responses[Number(status)];
    if (spec === undefined || !isPublished(spec.schema)) {
      throw new Error(`${where}: response ${status} must be a published schema`);
    }
  }
  if (!ROUTE_AUTH.includes(route.auth)) {
    throw new Error(`${where}: auth must be one of ${ROUTE_AUTH.join(", ")}`);
  }
  if (route.auth !== "public" && route.responses[401]?.schema !== ApiError) {
    throw new Error(`${where}: a route that needs a session must document 401 with ApiError`);
  }
  // The request guard runs before every route (docs/03 §2.1), so every route can answer 403.
  if (route.responses[403]?.schema !== ApiError) {
    throw new Error(`${where}: every route must document the request guard's 403 with ApiError`);
  }
  return route;
}

/** The request query a route accepts, after parsing (defaults applied). */
export type RouteQuery<R extends RouteDefinition> = R["query"] extends z.ZodObject
  ? z.output<R["query"]>
  : Record<string, never>;
/** The path parameters a route accepts, after parsing. */
export type RouteParams<R extends RouteDefinition> = R["params"] extends z.ZodObject
  ? z.output<R["params"]>
  : Record<string, never>;
/** The request body a route accepts, after parsing. */
export type RouteBody<R extends RouteDefinition> = R["body"] extends z.ZodType
  ? z.output<R["body"]>
  : undefined;
/** What a handler may return for a status: the schema's input, which the server parses on the way out. */
export type RouteReply<R extends RouteDefinition, S extends keyof R["responses"]> =
  R["responses"][S] extends ResponseSpec<infer Schema> ? z.input<Schema> : never;
