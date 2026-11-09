/**
 * @diwan/contracts: Zod schemas for entities, events, settings and actions; the OpenAPI source.
 * Names follow docs/04 (entities), docs/07 §4 (actions) and docs/08 §3 (notification events).
 */
export * from "./schemas.js";
export { apiRegistry, publish, publishedIds, type SchemaMeta } from "./registry.js";
export {
  buildOpenApiDocument,
  serialiseOpenApiDocument,
  OPENAPI_VERSION,
  type JsonSchema,
  type OpenApiDocument,
} from "./openapi/document.js";
// ci probe
