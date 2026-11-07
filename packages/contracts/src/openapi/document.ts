import { z } from "zod";

import "../schemas.js";
import { apiRegistry, extensibleIds } from "../registry.js";
import { type JsonSchema, addDiscriminators, normaliseNullable, openEnums } from "./normalise.js";

export type { JsonSchema };

export const OPENAPI_VERSION = "3.1.0";

export interface OpenApiDocument {
  openapi: typeof OPENAPI_VERSION;
  info: { title: string; version: string; description: string };
  jsonSchemaDialect: string;
  paths: Record<string, never>;
  components: { schemas: Record<string, JsonSchema> };
}

const COMPONENT_PREFIX = "#/components/schemas/";

/**
 * Builds the OpenAPI 3.1 document from every schema published with `publish()`.
 * OpenAPI 3.1 schemas are JSON Schema 2020-12, which Zod emits natively. Objects stay open
 * (no `additionalProperties: false`) so older clients keep working when fields are added.
 * `paths` stays empty until the server task (DIW-105) adds endpoints.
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
  for (const id of Object.keys(schemas).sort()) {
    // The dialect is declared once at the top level, and component names replace $id.
    const schema: JsonSchema = { ...(schemas[id] as JsonSchema) };
    delete schema["$schema"];
    delete schema["$id"];
    raw[id] = schema;
  }
  // Any JSON value. An empty schema says that directly, and the Swift generator maps it to
  // OpenAPIValueContainer; the recursive form Zod emits would be dropped.
  raw["JsonValue"] = { description: "Any JSON value" };

  const components = addDiscriminators(normaliseNullable(openEnums(raw, extensibleIds())));

  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: "Diwan API",
      version,
      description: "Generated from @diwan/contracts. Do not edit by hand.",
    },
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    paths: {},
    components: { schemas: components },
  };
}

/** Serialises the document the way it is committed: two-space JSON with a final newline. */
export function serialiseOpenApiDocument(document: OpenApiDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
