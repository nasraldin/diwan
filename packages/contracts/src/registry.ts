import { z } from "zod";

/**
 * Metadata every published schema carries. `id` becomes the OpenAPI component name.
 */
export interface SchemaMeta {
  id: string;
  description?: string;
  /**
   * The enum grows over time (new providers, actions, events …). Moca Studio validates it strictly,
   * but OpenAPI publishes it as a plain string listing the known values, so an older client
   * keeps decoding when the server adds one.
   */
  extensible?: boolean;
}

export interface PublishOptions {
  description?: string;
  extensible?: boolean;
}

/**
 * The schemas published in the OpenAPI document. Register a schema with {@link publish}.
 */
export const apiRegistry = z.registry<SchemaMeta>();

const ids = new Set<string>();
const extensible = new Set<string>();
const descriptions = new Map<string, string>();

/** Ids of published enums that grow over time (see {@link SchemaMeta.extensible}). */
export function extensibleIds(): ReadonlySet<string> {
  return extensible;
}

/**
 * Descriptions given to {@link publish}. Zod emits only `.describe()` text, not metadata of a
 * custom registry, so the OpenAPI builder adds these itself.
 */
export function publishedDescriptions(): ReadonlyMap<string, string> {
  return descriptions;
}

/** Ids of every published schema, in registration order. */
export function publishedIds(): readonly string[] {
  return [...ids];
}

/**
 * Registers `schema` as an OpenAPI component named `id` and returns it unchanged.
 * Throws if the id is already taken, so two schemas never share a component name.
 */
export function publish<T extends z.ZodType>(
  schema: T,
  id: string,
  options: PublishOptions = {},
): T {
  if (ids.has(id)) throw new Error(`Schema id "${id}" is already published`);
  ids.add(id);
  const meta: SchemaMeta = { id };
  if (options.description !== undefined) {
    meta.description = options.description;
    descriptions.set(id, options.description);
  }
  if (options.extensible === true) {
    meta.extensible = true;
    extensible.add(id);
  }
  apiRegistry.add(schema, meta);
  return schema;
}
