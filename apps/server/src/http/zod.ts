import type { FastifySchemaCompiler } from "fastify";
import type { FastifySerializerCompiler } from "fastify/types/schema.js";
import type { z } from "zod";

/** Request part a validation issue came from, as Fastify names it. */
export type HttpPart = "body" | "querystring" | "params" | "headers";

/** A request failed its contract schema. The error handler turns it into a 400 `ApiError`. */
export class RequestValidationError extends Error {
  readonly statusCode = 400;
  readonly part: HttpPart;
  readonly issues: readonly z.core.$ZodIssue[];

  constructor(part: HttpPart, issues: readonly z.core.$ZodIssue[]) {
    super(`Request ${part} failed validation`);
    this.name = "RequestValidationError";
    this.part = part;
    this.issues = issues;
  }
}

/** A handler returned something its response schema refuses. A server bug, never the client's. */
export class ResponseContractError extends Error {
  readonly issues: readonly z.core.$ZodIssue[];

  constructor(issues: readonly z.core.$ZodIssue[]) {
    super("Response does not match its contract schema");
    this.name = "ResponseContractError";
    this.issues = issues;
  }
}

const asZod = (schema: unknown): z.ZodType => schema as z.ZodType;

/** Validates request parts with the route's `@diwan/contracts` schemas (defaults applied). */
export const validatorCompiler: FastifySchemaCompiler<z.ZodType> = ({ schema, httpPart }) => {
  const zod = asZod(schema);
  return (data: unknown) => {
    const result = zod.safeParse(data);
    if (result.success) return { value: result.data };
    return {
      error: new RequestValidationError((httpPart ?? "body") as HttpPart, result.error.issues),
    };
  };
};

/**
 * Serialises responses through their contract schema. Parsing a full record with its public
 * view drops what the view leaves out (`secretRef`, hashes), so nothing server-only can leak.
 */
export const serializerCompiler: FastifySerializerCompiler<z.ZodType> = ({ schema }) => {
  const zod = asZod(schema);
  return (data: unknown) => {
    const result = zod.safeParse(data);
    if (!result.success) throw new ResponseContractError(result.error.issues);
    return JSON.stringify(result.data);
  };
};
