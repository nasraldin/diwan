import { z } from "zod";

import { Id, Usd } from "../primitives.js";
import { publish } from "../registry.js";

export const AgentRole = publish(
  z.enum([
    "planner",
    "builder",
    "reviewer",
    "security",
    "architect",
    "qa",
    "docs",
    "manager",
    "assistant",
  ]),
  "AgentRole",
);
export type AgentRole = z.infer<typeof AgentRole>;

/** Where an agent profile is available. */
export const AgentProfileScope = publish(
  z.enum(["global", "workspace", "project"]),
  "AgentProfileScope",
);
export type AgentProfileScope = z.infer<typeof AgentProfileScope>;

export const AgentProfile = publish(
  z.object({
    id: Id,
    name: z.string().trim().min(1),
    role: AgentRole,
    instructions: z.string().describe("Markdown system prompt fragment"),
    skills: z.array(Id),
    providerChain: z.array(Id).describe("Provider account ids in fallback order"),
    allowedTools: z.array(z.string().min(1)),
    deniedCommands: z.array(z.string().min(1)),
    maxConcurrentRuns: z.int().positive(),
    budget: Usd.nullable().default(null).describe("USD per day"),
    scope: AgentProfileScope,
  }),
  "AgentProfile",
);
export type AgentProfile = z.infer<typeof AgentProfile>;
