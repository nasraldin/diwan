import { z } from "zod";

import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

export const RunnerState = publish(z.enum(["online", "offline", "draining"]), "RunnerState");
export type RunnerState = z.infer<typeof RunnerState>;

export const RunnerOs = publish(z.enum(["macos", "linux", "windows"]), "RunnerOs");
export type RunnerOs = z.infer<typeof RunnerOs>;

/** A tool found by the runner's tool scan. */
export const RunnerTool = publish(
  z.object({
    name: z.string().min(1),
    version: z.string().min(1).nullable().default(null),
    signedIn: z.boolean(),
  }),
  "RunnerTool",
);
export type RunnerTool = z.infer<typeof RunnerTool>;

export const RunnerAdapter = publish(
  z.object({ id: z.string().min(1), version: z.string().min(1) }),
  "RunnerAdapter",
);
export type RunnerAdapter = z.infer<typeof RunnerAdapter>;

/** A machine that runs agents (UI says machine; code says runner). */
export const Runner = publish(
  z.object({
    id: Id,
    name: z.string().trim().min(1),
    os: RunnerOs,
    homeFolder: z.string().min(1).describe("Default ~/Diwan"),
    tools: z.array(RunnerTool),
    adapters: z.array(RunnerAdapter),
    maxConcurrency: z.int().positive(),
    workspaces: z.array(Id),
    state: RunnerState,
    lastHeartbeatAt: Timestamp.nullable().default(null),
  }),
  "Runner",
);
export type Runner = z.infer<typeof Runner>;
