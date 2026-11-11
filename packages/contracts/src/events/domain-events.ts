import { z } from "zod";

import { Approval } from "../entities/approval.js";
import { Notification } from "../entities/notification.js";
import { Device, Owner } from "../entities/owner.js";
import { ProviderAccount } from "../entities/provider-account.js";
import { Run } from "../entities/run.js";
import { Runner } from "../entities/runner.js";
import { WorkItem } from "../entities/work-item.js";
import { Workspace } from "../entities/workspace.js";
import { Timestamp } from "../primitives.js";
import { publish } from "../registry.js";
import { RunEvent } from "./run-events.js";

const envelope = {
  seq: z.int().nonnegative().describe("Position in the server's append-only event log"),
  at: Timestamp,
};

/**
 * State changes the server publishes on the WebSocket (docs/03 §2.1). Add a variant here
 * when a task adds a new kind of change.
 */
export const DomainEvent = publish(
  z.discriminatedUnion("type", [
    publish(
      z.object({ ...envelope, type: z.literal("task.updated"), payload: WorkItem }),
      "DomainEventTaskUpdated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("run.event"), payload: RunEvent }),
      "DomainEventRunEvent",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("run.updated"), payload: Run }),
      "DomainEventRunUpdated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("approval.created"), payload: Approval }),
      "DomainEventApprovalCreated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("notification.created"), payload: Notification }),
      "DomainEventNotificationCreated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("device.updated"), payload: Device }),
      "DomainEventDeviceUpdated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("owner.updated"), payload: Owner }),
      "DomainEventOwnerUpdated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("runner.updated"), payload: Runner }),
      "DomainEventRunnerUpdated",
    ),
    publish(
      z.object({
        ...envelope,
        type: z.literal("provider_account.updated"),
        payload: ProviderAccount,
      }),
      "DomainEventProviderAccountUpdated",
    ),
    publish(
      z.object({ ...envelope, type: z.literal("workspace.updated"), payload: Workspace }),
      "DomainEventWorkspaceUpdated",
    ),
  ]),
  "DomainEvent",
);
export type DomainEvent = z.infer<typeof DomainEvent>;
export type DomainEventType = DomainEvent["type"];
