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

/**
 * Publishes enums that grow over time as plain strings that list the known values, so an
 * older client keeps decoding when the server adds a provider, action or event. Moca Studio itself
 * still validates them strictly with Zod.
 */
export function openEnums(
  components: Readonly<Record<string, JsonSchema>>,
  ids: ReadonlySet<string>,
): Record<string, JsonSchema> {
  const out: Record<string, JsonSchema> = { ...components };
  for (const id of ids) {
    const schema = components[id];
    const values = schema?.["enum"];
    if (schema === undefined || !Array.isArray(values)) {
      throw new Error(`Extensible component ${id} is not an enum`);
    }
    const description =
      typeof schema["description"] === "string" ? `${schema["description"]} ` : "";
    out[id] = {
      type: "string",
      description: `${description}Known values: ${values.join(", ")}. More may be added; treat unknown values gracefully.`,
      examples: values,
    };
  }
  return out;
}

const constOf = (schema: JsonSchema | undefined, property: string): string | undefined => {
  const properties = schema?.["properties"];
  if (!isSchema(properties)) return undefined;
  const field = properties[property];
  return isSchema(field) && typeof field["const"] === "string" ? field["const"] : undefined;
};

function oneOfRefs(members: unknown[]): string[] | undefined {
  const targets = members.map((member) =>
    isSchema(member) && typeof member["$ref"] === "string" && member["$ref"].startsWith(REF_PREFIX)
      ? member["$ref"]
      : undefined,
  );
  if (targets.includes(undefined)) return undefined;
  return targets as string[];
}

function discriminatorMapping(
  components: Readonly<Record<string, JsonSchema>>,
  refs: readonly string[],
  propertyName: string,
): Record<string, string> | undefined {
  const mapping: Record<string, string> = {};
  for (const ref of refs) {
    const value = constOf(components[ref.slice(REF_PREFIX.length)], propertyName);
    if (value !== undefined) mapping[value] = ref;
  }
  return Object.keys(mapping).length === refs.length ? mapping : undefined;
}

/**
 * Adds an OpenAPI `discriminator` to every `oneOf` whose members are references that each
 * fix the same property to a constant (`type`, `kind`). Generated clients then get named
 * cases (`.started`, `.rateLimited`) instead of positional ones, and decode in one step.
 */
export function addDiscriminators(
  components: Readonly<Record<string, JsonSchema>>,
): Record<string, JsonSchema> {
  const out: Record<string, JsonSchema> = { ...components };
  for (const [id, schema] of Object.entries(components)) {
    const members = schema["oneOf"];
    if (!Array.isArray(members) || members.length === 0) continue;
    const refs = oneOfRefs(members);
    if (refs === undefined) continue;
    const first = components[refs[0]?.slice(REF_PREFIX.length) ?? ""];
    const candidates = isSchema(first?.["properties"]) ? Object.keys(first["properties"]) : [];
    const propertyName = candidates.find((property) =>
      refs.every(
        (ref) => constOf(components[ref.slice(REF_PREFIX.length)], property) !== undefined,
      ),
    );
    if (propertyName === undefined) continue;
    const mapping = discriminatorMapping(components, refs, propertyName);
    if (mapping === undefined) {
      throw new Error(`Component ${id} repeats a ${propertyName} value`);
    }
    out[id] = { ...schema, discriminator: { propertyName, mapping } };
  }
  return out;
}
