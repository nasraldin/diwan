// The node's messages as JSON exactly as packages/contracts (Zod) writes the same values, which is
// what today's clients read (DIW-954). proto3's JSON mapping differs in two ways, declared per
// field in the schema with app.options.v1.json:
//
//   - a field Zod writes as `null` when unset (`.nullable()`) is written as `null`, not left out;
//   - a list or map Zod leaves out when it has none (`.optional()`) is left out, not written empty.
//
// Every other unset field with presence is left out, and every field without presence is written,
// zero or not. The Go node writes the same with node/internal/schema.
import {
  type DescField,
  type DescMessage,
  type JsonValue,
  type MessageShape,
  fromJson,
  getOption,
  toJson,
} from "@bufbuild/protobuf";
import { type ReflectMessage, reflect } from "@bufbuild/protobuf/reflect";
import { FeatureSet_FieldPresence } from "@bufbuild/protobuf/wkt";

import { json as jsonOptions } from "./gen/app/options/v1/json_pb.js";

/** Writes `message` as packages/contracts writes the same value. */
export function toContractJson<Desc extends DescMessage>(
  schema: Desc,
  message: MessageShape<Desc>,
): JsonValue {
  const value = toJson(schema, message, { alwaysEmitImplicit: true });
  shape(reflect(schema, message), value);
  return value;
}

/** Reads JSON written by packages/contracts or {@link toContractJson}; `null` reads as unset. */
export function fromContractJson<Desc extends DescMessage>(
  schema: Desc,
  json: JsonValue,
): MessageShape<Desc> {
  return fromJson(schema, json);
}

type JsonObject = Record<string, JsonValue>;

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function shapeList(
  message: ReflectMessage,
  field: Extract<DescField, { fieldKind: "list" }>,
  value: JsonObject,
): void {
  const list = message.get(field);
  if (list.size === 0 && getOption(field, jsonOptions).omitEmpty) {
    Reflect.deleteProperty(value, field.jsonName);
    return;
  }
  const items = value[field.jsonName];
  if (field.listKind !== "message" || !Array.isArray(items)) return;
  let index = 0;
  for (const item of list) {
    shape(item as ReflectMessage, items[index]);
    index += 1;
  }
}

function shapeMap(
  message: ReflectMessage,
  field: Extract<DescField, { fieldKind: "map" }>,
  value: JsonObject,
): void {
  const map = message.get(field);
  if (map.size === 0 && getOption(field, jsonOptions).omitEmpty) {
    Reflect.deleteProperty(value, field.jsonName);
    return;
  }
  const values = value[field.jsonName];
  if (field.mapKind !== "message" || !isObject(values)) return;
  for (const [mapKey, item] of map) {
    shape(item as ReflectMessage, values[String(mapKey)]);
  }
}

/** Changes `value`, the JSON of `message` with every implicit field written, to the contracts' form. */
function shape(message: ReflectMessage, value: JsonValue | undefined): void {
  if (!isObject(value) || message.desc.typeName.startsWith("google.protobuf.")) return;
  for (const field of message.fields) {
    const key = field.jsonName;
    if (field.fieldKind === "list") {
      shapeList(message, field, value);
    } else if (field.fieldKind === "map") {
      shapeMap(message, field, value);
    } else if (field.presence !== FeatureSet_FieldPresence.IMPLICIT && !message.isSet(field)) {
      if (getOption(field, jsonOptions).nullable) value[key] = null;
      else Reflect.deleteProperty(value, key);
    } else if (field.fieldKind === "message") {
      shape(message.get(field), value[key]);
    }
  }
}
