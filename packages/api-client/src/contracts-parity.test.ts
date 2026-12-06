import {
  type DescField,
  type DescMessage,
  type JsonValue,
  createRegistry,
  getOption,
} from "@bufbuild/protobuf";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import * as api from "./index.js";
import { field as fieldRules } from "./gen/buf/validate/validate_pb.js";
import {
  DomainEvent,
  NotificationEventId,
  RunEventType,
  ValidationMessage,
} from "@diwan/contracts";

/** packages/contracts/fixtures/proto-parity.json: what the schema must cover, and Zod's samples. */
interface ParityFixture {
  entities: string[];
  runEventTypes: string[];
  validationMessageKeys: string[];
  fixtures: { schema: string; json: unknown }[];
}

const fixture = JSON.parse(
  readFileSync(
    createRequire(import.meta.url).resolve("@diwan/contracts/proto-parity.json"),
    "utf8",
  ),
) as ParityFixture;

const registry = createRegistry(
  ...Object.values(api).filter(
    (value): value is typeof api.file_app_domain_v1_owner =>
      typeof value === "object" && "kind" in value && value.kind === "file",
  ),
);

function message(name: string): DescMessage {
  const desc = registry.getMessage(`app.domain.v1.${name}`);
  if (desc === undefined) throw new Error(`no message app.domain.v1.${name} in the schema`);
  return desc;
}

/** "tool_call" → "ToolCall", "provider_account.updated" → "ProviderAccountUpdated". */
const pascal = (value: string): string =>
  value
    .split(/[_.]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

/** The `in` list of a string field's rule. */
function valuesOf(desc: DescMessage, name: string): string[] {
  const field: DescField | undefined = desc.fields.find((f) => f.name === name);
  if (field === undefined) throw new Error(`${desc.typeName} has no field ${name}`);
  const rules = getOption(field, fieldRules);
  return rules.type.case === "string" ? rules.type.value.in : [];
}

describe("the schema covers packages/contracts (DIW-954)", () => {
  it.each(fixture.entities)("has a message for the docs/04 entity %s", (name) => {
    expect(message(name).typeName).toBe(`app.domain.v1.${name}`);
  });

  it("has the 12 normalised run event types, each with a typed variant", () => {
    expect(valuesOf(message("RunEvent"), "type")).toEqual(RunEventType.options);
    for (const type of RunEventType.options)
      expect(message(`RunEvent${pascal(type)}`)).toBeDefined();
  });

  it("has the 19 notification event ids", () => {
    expect(valuesOf(message("Notification"), "event")).toEqual(NotificationEventId.options);
    expect(NotificationEventId.options).toHaveLength(19);
  });

  it("has the 10 domain event variants", () => {
    const types = DomainEvent.options.map((option) => option.shape.type.value);
    expect(valuesOf(message("DomainEvent"), "type")).toEqual(types);
    for (const type of types) expect(message(`DomainEvent${pascal(type)}`)).toBeDefined();
  });

  it("has every validation message key, the same keys packages/i18n has text for", () => {
    expect(valuesOf(message("ValidationMessage"), "key")).toEqual(Object.values(ValidationMessage));
  });

  it("is the fixture packages/contracts writes now (pnpm --filter @diwan/contracts proto-fixture)", () => {
    expect(fixture.entities).toHaveLength(24);
    expect(fixture.runEventTypes).toEqual(RunEventType.options);
    expect(fixture.validationMessageKeys).toEqual(Object.values(ValidationMessage));
  });
});

describe("Zod's samples round-trip through the generated TypeScript types (DIW-954)", () => {
  const cases = fixture.fixtures.flatMap((sample) => {
    const type = (sample.json as { type?: string }).type ?? "";
    const names = [sample.schema];
    if (sample.schema === "RunEvent" || sample.schema === "DomainEvent") {
      names.push(`${sample.schema}${pascal(type)}`);
    }
    return names.map((name) => ({ name, type, json: sample.json }));
  });

  it.each(cases)("$name $type is written back as the same JSON", ({ name, json }) => {
    const desc = message(name);
    const read = api.fromContractJson(desc, json as JsonValue);
    expect(api.toContractJson(desc, read)).toEqual(json);
  });
});
