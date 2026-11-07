import { z } from "zod";

import { GitSha, HttpUrl, Id, Timestamp, Usd } from "../primitives.js";
import { publish } from "../registry.js";
import { AgentRole } from "./agent-profile.js";
import { RepoVisibility } from "./code-host.js";
import { BoardColumn, ProjectKey } from "./work-item.js";

export const ProjectSource = publish(z.enum(["created", "imported", "local"]), "ProjectSource");
export type ProjectSource = z.infer<typeof ProjectSource>;

export const ProjectState = publish(z.enum(["active", "paused", "archived"]), "ProjectState");
export type ProjectState = z.infer<typeof ProjectState>;

export const ProvisioningState = publish(
  z.enum(["pending", "running", "ready", "failed"]),
  "ProvisioningState",
);
export type ProvisioningState = z.infer<typeof ProvisioningState>;

/** Primary repository of a project. `hostId` points to the local host for local-only projects. */
export const ProjectRepo = publish(
  z.object({
    hostId: Id,
    fullName: z.string().min(1).describe("owner/name on the host"),
    url: HttpUrl.nullable().default(null).describe("Null for local-only repositories"),
    defaultBranch: z.string().min(1),
    visibility: RepoVisibility,
  }),
  "ProjectRepo",
);
export type ProjectRepo = z.infer<typeof ProjectRepo>;

const Command = z.string().min(1).nullable().default(null);

/** What agents need to know; written to AGENTS.md / CLAUDE.md. */
export const ProjectContext = publish(
  z.object({
    summary: z.string(),
    stack: z.array(z.string().min(1)),
    commands: z.object({
      install: Command,
      build: Command,
      test: Command,
      lint: Command,
      run: Command,
    }),
    environments: z.array(z.string().min(1)),
    sensitivePaths: z.array(z.string().min(1)).describe("Globs"),
    rules: z.string().describe("Markdown"),
  }),
  "ProjectContext",
);
export type ProjectContext = z.infer<typeof ProjectContext>;

export const Budget = publish(
  z
    .object({ daily: Usd.nullable().default(null), monthly: Usd.nullable().default(null) })
    .describe("USD; null = no limit"),
  "Budget",
);
export type Budget = z.infer<typeof Budget>;

export const Project = publish(
  z.object({
    id: Id,
    workspaceId: Id,
    key: ProjectKey,
    name: z.string().trim().min(1),
    color: z.string().min(1).describe("Design token name"),
    source: ProjectSource,
    repo: ProjectRepo,
    context: ProjectContext,
    machines: z.array(Id).describe("Allowed runner ids"),
    provisioning: z.object({ state: ProvisioningState, lastRunId: Id.nullable().default(null) }),
    defaultAgents: z.partialRecord(AgentRole, Id).describe("Role → agent profile id"),
    wipLimits: z.partialRecord(BoardColumn, z.int().positive()),
    budget: Budget,
    state: ProjectState,
  }),
  "Project",
);
export type Project = z.infer<typeof Project>;

export const ProjectCloneState = publish(
  z.enum(["cloning", "ready", "dirty", "error"]),
  "ProjectCloneState",
);
export type ProjectCloneState = z.infer<typeof ProjectCloneState>;

/** The main copy of a project on one machine. `dirty` = the owner has local changes. */
export const ProjectClone = publish(
  z.object({
    projectId: Id,
    runnerId: Id,
    path: z.string().min(1).describe("<home>/<Workspace>/<project>"),
    headSha: GitSha.nullable().default(null),
    state: ProjectCloneState,
    lastSyncedAt: Timestamp.nullable().default(null),
  }),
  "ProjectClone",
);
export type ProjectClone = z.infer<typeof ProjectClone>;

/** Provisioning steps P1–P11 (docs/17). */
export const ProvisioningStepId = publish(
  z.enum(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10", "P11"]),
  "ProvisioningStepId",
);
export type ProvisioningStepId = z.infer<typeof ProvisioningStepId>;

export const ProvisioningStepState = publish(
  z.enum(["pending", "running", "done", "failed", "skipped"]),
  "ProvisioningStepState",
);
export type ProvisioningStepState = z.infer<typeof ProvisioningStepState>;

export const ProvisioningStep = publish(
  z.object({
    id: ProvisioningStepId,
    state: ProvisioningStepState,
    error: z.string().min(1).nullable().default(null),
    startedAt: Timestamp.nullable().default(null),
    endedAt: Timestamp.nullable().default(null),
  }),
  "ProvisioningStep",
);
export type ProvisioningStep = z.infer<typeof ProvisioningStep>;

export const ProvisioningRun = publish(
  z.object({
    id: Id,
    projectId: Id,
    plan: z.array(z.object({ id: ProvisioningStepId, text: z.string().min(1) })),
    steps: z.array(ProvisioningStep),
    createdRepo: ProjectRepo.nullable().default(null),
  }),
  "ProvisioningRun",
);
export type ProvisioningRun = z.infer<typeof ProvisioningRun>;
