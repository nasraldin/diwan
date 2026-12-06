import { brand } from "../brand.js";
import { z } from "zod";

import { apiRoutes } from "../api/index.js";
import type { RouteDefinition } from "../api/route.js";
import "../schemas.js";
import { apiRegistry, extensibleIds, publishedDescriptions } from "../registry.js";
import { type JsonSchema, addDiscriminators, normaliseNullable, openEnums } from "./normalise.js";

export type { JsonSchema };

export const OPENAPI_VERSION = "3.1.0";

export interface OpenApiDocument {
  openapi: typeof OPENAPI_VERSION;
  info: { title: string; version: string; description: string };
  jsonSchemaDialect: string;
  paths: Record<string, Record<string, JsonSchema>>;
  components: {
    schemas: Record<string, JsonSchema>;
    securitySchemes: Record<string, JsonSchema>;
  };
}

const COMPONENT_PREFIX = "#/components/schemas/";

/** Code-unit order: the same on every machine, whatever its locale. */
const byCodeUnit = (left: string, right: string): number => {
  if (left < right) return -1;
  return left > right ? 1 : 0;
};

/**
 * Builds the OpenAPI 3.1 document from every schema published with `publish()`.
 * OpenAPI 3.1 schemas are JSON Schema 2020-12, which Zod emits natively. Request bodies are
 * closed (`additionalProperties: false`): the server refuses a key it does not know. Every
 * other object stays open, so older clients keep working when the server adds fields.
 * `paths` lists every route in `apiRoutes`; every route that is not public carries
 * `security: [{ bearer: [] }]` (the session's access token, docs/03 §2.1a).
 */
export function buildOpenApiDocument(version: string): OpenApiDocument {
  const { schemas } = z.toJSONSchema(apiRegistry, {
    target: "draft-2020-12",
    // "input" leaves objects open (no additionalProperties: false) and lists as required only
    // what a request must send: nullable and defaulted fields (`.default(null)`, `.default([])`)
    // are optional. The server still always sends them, so clients see them as optional values
    // that are in practice always present. One document then serves requests and responses.
    io: "input",
    unrepresentable: "throw",
    uri: (id) => `${COMPONENT_PREFIX}${id}`,
  });

  const raw: Record<string, JsonSchema> = {};
  for (const id of Object.keys(schemas).sort(byCodeUnit)) {
    // The dialect is declared once at the top level, and component names replace $id.
    const schema: JsonSchema = { ...(schemas[id] as JsonSchema) };
    delete schema["$schema"];
    delete schema["$id"];
    const description = publishedDescriptions().get(id);
    if (description !== undefined && schema["description"] === undefined) {
      schema["description"] = description;
    }
    raw[id] = schema;
  }
  // Any JSON value. An empty schema says that directly, and the Swift generator maps it to
  // OpenAPIValueContainer; the recursive form Zod emits would be dropped.
  raw["JsonValue"] = { description: "Any JSON value" };

  const components = addDiscriminators(normaliseNullable(openEnums(raw, extensibleIds())));

  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: `${brand.name.en} API`,
      version,
      description: "Generated from @diwan/contracts. Do not edit by hand.",
    },
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    paths: buildPaths(),
    components: {
      schemas: components,
      securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    },
  };
}

/** Serialises the document the way it is committed: two-space JSON with a final newline. */
export function serialiseOpenApiDocument(document: OpenApiDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

const refTo = (schema: z.ZodType): JsonSchema => {
  const meta = apiRegistry.get(schema);
  if (meta === undefined) throw new Error("Route schemas must be published components");
  return { $ref: `${COMPONENT_PREFIX}${meta.id}` };
};

const json = (schema: z.ZodType): JsonSchema => ({
  "application/json": { schema: refTo(schema) },
});

/** Query and path parameters, one per field, with inline schemas (they are plain values). */
function parameters(location: "query" | "path", object: z.ZodObject | undefined): JsonSchema[] {
  if (object === undefined) return [];
  return Object.entries(object.shape).map(([name, field]) => {
    const schema: JsonSchema = {
      ...(z.toJSONSchema(field as z.ZodType, {
        target: "draft-2020-12",
        io: "input",
        unrepresentable: "throw",
      }) as JsonSchema),
    };
    delete schema["$schema"];
    const description = schema["description"];
    delete schema["description"];
    const parameter: JsonSchema = {
      name,
      in: location,
      required: location === "path" || !(field as z.ZodType).safeParse(undefined).success,
      schema,
    };
    if (typeof description === "string") parameter["description"] = description;
    return parameter;
  });
}

function operation(route: RouteDefinition): JsonSchema {
  const responses: Record<string, JsonSchema> = {};
  for (const [status, spec] of Object.entries(route.responses)) {
    const response: JsonSchema = { description: spec.description, content: json(spec.schema) };
    if (spec.headers !== undefined) {
      response["headers"] = Object.fromEntries(
        Object.entries(spec.headers).map(([name, header]) => {
          const schema = z.toJSONSchema(header.schema, {
            target: "draft-2020-12",
            io: "output",
            unrepresentable: "throw",
          }) as JsonSchema;
          delete schema["$schema"];
          return [name, { description: header.description, schema }];
        }),
      );
    }
    responses[status] = response;
  }
  const op: JsonSchema = {
    operationId: route.operationId,
    summary: route.summary,
    tags: [...route.tags],
  };
  if (route.description !== undefined) op["description"] = route.description;
  const params = [...parameters("path", route.params), ...parameters("query", route.query)];
  if (params.length > 0) op["parameters"] = params;
  if (route.body !== undefined) op["requestBody"] = { required: true, content: json(route.body) };
  if (route.auth !== "public") op["security"] = [{ bearer: [] }];
  op["responses"] = responses;
  return op;
}

function buildPaths(): Record<string, Record<string, JsonSchema>> {
  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const route of apiRoutes as readonly RouteDefinition[]) {
    const item = (paths[route.path] ??= {});
    const method = route.method.toLowerCase();
    if (item[method] !== undefined)
      throw new Error(`Duplicate route ${route.method} ${route.path}`);
    item[method] = operation(route);
  }
  return paths;
}
