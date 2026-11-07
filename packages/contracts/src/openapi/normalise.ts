/** JSON Schema object as emitted by Zod. */
export type JsonSchema = Record<string, unknown>;

const REF_PREFIX = "#/components/schemas/";

const isSchema = (value: unknown): value is JsonSchema =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isNullSchema = (value: unknown): boolean =>
  isSchema(value) && value["type"] === "null" && Object.keys(value).length === 1;

/**
 * Rewrites Zod's nullable form, `anyOf: [T, {type: "null"}]`, as `type: [T, "null"]`.
 *
 * Both are valid JSON Schema 2020-12, but swift-openapi-generator understands only the
 * second: it drops `anyOf` properties that include null, so iOS would lose those fields.
 * A nullable `$ref` is inlined, because a `$ref` cannot be widened to allow null.
 */
export function normaliseNullable(
  components: Readonly<Record<string, JsonSchema>>,
): Record<string, JsonSchema> {
  const resolved = new Map<string, JsonSchema>();
  const resolving = new Set<string>();

  const component = (name: string): JsonSchema => {
    const done = resolved.get(name);
    if (done !== undefined) return done;
    const raw = components[name];
    if (raw === undefined) throw new Error(`Unknown component ${name}`);
    if (resolving.has(name)) throw new Error(`Cannot inline recursive component ${name}`);
    resolving.add(name);
    const schema = walk(raw) as JsonSchema;
    resolving.delete(name);
    resolved.set(name, schema);
    return schema;
  };

  const widen = (node: JsonSchema): JsonSchema | undefined => {
    const anyOf = node["anyOf"];
    if (!Array.isArray(anyOf) || anyOf.length !== 2) return undefined;
    const nullIndex = anyOf.findIndex(isNullSchema);
    if (nullIndex === -1) return undefined;

    let base: unknown = anyOf[1 - nullIndex];
    if (isSchema(base) && typeof base["$ref"] === "string" && base["$ref"].startsWith(REF_PREFIX)) {
      // Keep keywords written beside the $ref (such as a description) over the component's.
      const siblings: JsonSchema = { ...base };
      delete siblings["$ref"];
      base = { ...component(base["$ref"].slice(REF_PREFIX.length)), ...siblings };
    }
    if (!isSchema(base) || typeof base["type"] !== "string") return undefined;

    const outer: JsonSchema = { ...node };
    delete outer["anyOf"];
    const widened: JsonSchema = { ...base, ...outer, type: [base["type"], "null"] };
    if (Array.isArray(base["enum"])) widened["enum"] = [...(base["enum"] as unknown[]), null];
    return widened;
  };

  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!isSchema(node)) return node;
    const out: JsonSchema = {};
    for (const [key, child] of Object.entries(node)) out[key] = walk(child);
    return widen(out) ?? out;
  };

  return Object.fromEntries(Object.keys(components).map((name) => [name, component(name)]));
}
