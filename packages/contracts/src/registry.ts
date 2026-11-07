import { z } from "zod";

/**
 * Metadata every published schema carries. `id` becomes the OpenAPI component name.
 */
export interface SchemaMeta {
  id: string;
  description?: string;
}

/**
 * The schemas published in the OpenAPI document. Register a schema with {@link publish}.
 */
export const apiRegistry = z.registry<SchemaMeta>();

const ids = new Set<string>();

/** Ids of every published schema, in registration order. */
export function publishedIds(): readonly string[] {
  return [...ids];
}

/**
 * Registers `schema` as an OpenAPI component named `id` and returns it unchanged.
 * Throws if the id is already taken, so two schemas never share a component name.
 */
export function publish<T extends z.ZodType>(schema: T, id: string, description?: string): T {
  if (ids.has(id)) throw new Error(`Schema id "${id}" is already published`);
  ids.add(id);
  apiRegistry.add(schema, description === undefined ? { id } : { id, description });
  return schema;
}
