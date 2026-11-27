import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

export const RunnerState = publish(z.enum(["online", "offline", "draining"]), "RunnerState");
export type RunnerState = z.infer<typeof RunnerState>;

export const RunnerOs = publish(z.enum(["macos", "linux", "windows"]), "RunnerOs");
export type RunnerOs = z.infer<typeof RunnerOs>;

/**
 * Tools the machine scan looks for (docs/17 §5 C1). Grows as adapters land, so clients must
 * handle unknown values.
 */
export const RunnerToolName = publish(
  z.enum([
    "claude-code",
    "codex",
    "opencode",
    "gemini-cli",
    "git",
    "gh",
    "glab",
    "node",
    "pnpm",
    "python",
    "dotnet",
    "swift",
  ]),
  "RunnerToolName",
  { extensible: true },
);
export type RunnerToolName = z.infer<typeof RunnerToolName>;

/**
 * What a tool is for. `agent`: an agent CLI that signs in. `git`: required. `helper`: code host
 * CLIs. `runtime`: runtimes and package managers, used for templates.
 */
export const RunnerToolKind = publish(
  z.enum(["agent", "git", "helper", "runtime"]),
  "RunnerToolKind",
);
export type RunnerToolKind = z.infer<typeof RunnerToolKind>;

/**
 * One row's state in the scan table (S14 C1). `signed_in` / `signed_out`: an installed agent CLI.
 * `ready`: any other installed tool. `outdated`: installed but older than Moca Studio needs
 * (Git before 2.41). `missing`: not installed.
 */
export const RunnerToolStatus = publish(
  z.enum(["signed_in", "signed_out", "ready", "outdated", "missing"]),
  "RunnerToolStatus",
);
export type RunnerToolStatus = z.infer<typeof RunnerToolStatus>;

/** A tool found by the runner's tool scan: one row of the S14 C1 table. */
export const RunnerTool = publish(
  z
    .object({
      name: RunnerToolName,
      kind: RunnerToolKind,
      version: z.string().min(1).nullable().default(null).describe("Null when missing"),
      signedIn: z.boolean().describe("True only when status is signed_in"),
      status: RunnerToolStatus,
    })
    .refine((tool) => tool.signedIn === (tool.status === "signed_in"), {
      message: M.runnerToolStatus,
      path: ["signedIn"],
    })
    .refine((tool) => (tool.version === null) === (tool.status === "missing"), {
      message: M.runnerToolStatus,
      path: ["version"],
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
    homeFolder: z.string().min(1).describe("Default ~/Moca Studio"),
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
