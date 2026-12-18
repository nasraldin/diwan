import { describe, expect, it } from "vitest";
import type { z } from "zod";

import * as contracts from "./index.js";
import {
  DomainEvent,
  NotificationEventId,
  RunEvent,
  RunEventType,
  ValidationMessage,
} from "./index.js";
import { DOC_04_ENTITIES, runEventPayloads, sampleIds, samples } from "./fixtures.test-helper.js";

/**
 * The parity fixture between these schemas and the Protocol Buffers schema in proto/ (DIW-954),
 * `packages/api-client/testdata/proto-parity.json`. It holds the lists the schema must cover and
 * every sample as these schemas write it (after parsing, so with their defaults and nulls). The Go
 * node (node/internal/schema) and @diwan/api-client read each sample into the generated types and
 * must write back exactly the same JSON. Regenerate with
 * `pnpm --filter @diwan/contracts proto-fixture` and commit the result.
 */
const FIXTURE = "../../api-client/testdata/proto-parity.json";

const { id, at } = sampleIds;

/** The entity each DomainEvent variant carries (docs/03 §2.1). */
const domainEventPayloads: Record<DomainEvent["type"], unknown> = {
  "task.updated": samples.WorkItem,
  "run.event": samples.RunEvent,
  "run.updated": samples.Run,
  "approval.created": samples.Approval,
  "notification.created": samples.Notification,
  "device.updated": samples.Device,
  "owner.updated": samples.Owner,
  "runner.updated": samples.Runner,
  "provider_account.updated": samples.ProviderAccount,
  "workspace.updated": samples.Workspace,
};

interface Sample {
  /** The schema it is a sample of: its message name in proto/app/domain/v1. */
  schema: string;
  json: unknown;
}

function written(schema: z.ZodType, value: unknown): unknown {
  // Through JSON, as a server writes it: no undefined, no Date objects.
  return JSON.parse(JSON.stringify(schema.parse(value))) as unknown;
}

function buildFixture(): string {
  const fixtures: Sample[] = DOC_04_ENTITIES.map((name) => ({
    schema: name,
    json: written(contracts[name], samples[name]),
  }));
  for (const type of RunEventType.options) {
    fixtures.push({
      schema: "RunEvent",
      json: written(RunEvent, { runId: id(20), seq: 1, at, type, payload: runEventPayloads[type] }),
    });
  }
  for (const option of DomainEvent.options) {
    const type = option.shape.type.value;
    fixtures.push({
      schema: "DomainEvent",
      json: written(DomainEvent, { seq: 1, at, type, payload: domainEventPayloads[type] }),
    });
  }
  const fixture = {
    entities: DOC_04_ENTITIES,
    runEventTypes: RunEventType.options,
    notificationEventIds: NotificationEventId.options,
    domainEventTypes: DomainEvent.options.map((option) => option.shape.type.value),
    validationMessageKeys: Object.values(ValidationMessage),
    fixtures,
  };
  return JSON.stringify(fixture, null, 2) + "\n";
}

describe("the parity fixture of proto/ (DIW-954)", () => {
  it("matches the committed API client parity fixture (pnpm --filter @diwan/contracts proto-fixture)", async () => {
    await expect(buildFixture()).toMatchFileSnapshot(FIXTURE);
  });
});
