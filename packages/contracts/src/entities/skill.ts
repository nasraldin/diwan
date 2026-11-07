import { z } from "zod";

import { Id } from "../primitives.js";
import { publish } from "../registry.js";
import { Scope } from "./policy.js";

export const SkillFile = publish(
  z.object({ path: z.string().min(1), content: z.string() }),
  "SkillFile",
);
export type SkillFile = z.infer<typeof SkillFile>;

export const Skill = publish(
  z.object({
    id: Id,
    name: z.string().trim().min(1),
    description: z.string(),
    content: z.object({ markdown: z.string(), files: z.array(SkillFile) }),
    scope: Scope,
    targets: z.array(z.string().min(1)).describe("Adapter ids the skill compiles to"),
    version: z.int().positive(),
  }),
  "Skill",
);
export type Skill = z.infer<typeof Skill>;
