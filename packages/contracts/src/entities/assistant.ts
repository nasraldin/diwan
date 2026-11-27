import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { HttpsUrl, Id, RepoPath, RunUsage, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";

/** What a conversation is about. Unset ids mean the wider context. */
export const AssistantContext = publish(
  z.object({
    workspaceId: Id.nullable().default(null),
    projectId: Id.nullable().default(null),
    workItemId: Id.nullable().default(null),
  }),
  "AssistantContext",
);
export type AssistantContext = z.infer<typeof AssistantContext>;

export const AssistantConversation = publish(
  z.object({
    id: Id,
    title: z.string(),
    context: AssistantContext,
    pinned: z.boolean(),
    createdAt: Timestamp,
  }),
  "AssistantConversation",
);
export type AssistantConversation = z.infer<typeof AssistantConversation>;

/** quick = small fast model, deep = strongest model, basic = no model (docs/18). */
export const AnswerTier = publish(z.enum(["quick", "deep", "basic"]), "AnswerTier");
export type AnswerTier = z.infer<typeof AnswerTier>;

export const AnsweredBy = publish(
  z
    .object({
      providerAccountId: Id.nullable().default(null),
      model: z.string().min(1).nullable().default(null),
      tier: AnswerTier,
    })
    .refine(
      (answer) =>
        answer.tier !== "basic" || (answer.providerAccountId === null && answer.model === null),
      {
        message: M.basicModeAnswer,
      },
    ),
  "AnsweredBy",
);
export type AnsweredBy = z.infer<typeof AnsweredBy>;

/** A rich card in a message; `refId` points to the task, approval or usage it shows. */
export const AssistantCard = publish(
  z.object({
    kind: z.enum(["task", "approval", "confirmation", "usage"]),
    refId: Id.nullable().default(null),
  }),
  "AssistantCard",
);
export type AssistantCard = z.infer<typeof AssistantCard>;

/**
 * Where an answer came from (docs/18 §6: tasks, runs, files), shown as chips. A typed
 * reference, never free text, so clients only ever link to Moca Studio objects or https pages.
 */
export const AssistantSource = publish(
  z.discriminatedUnion("kind", [
    publish(
      z.object({ kind: z.literal("workItem"), title: z.string().min(1), refId: Id }),
      "AssistantSourceWorkItem",
    ),
    publish(
      z.object({ kind: z.literal("run"), title: z.string().min(1), refId: Id }),
      "AssistantSourceRun",
    ),
    publish(
      z.object({
        kind: z.literal("file"),
        title: z.string().min(1),
        projectId: Id,
        path: RepoPath.describe("Path inside the project's repository"),
      }),
      "AssistantSourceFile",
    ),
    publish(
      z.object({ kind: z.literal("web"), title: z.string().min(1), url: HttpsUrl }),
      "AssistantSourceWeb",
    ),
  ]),
  "AssistantSource",
);
export type AssistantSource = z.infer<typeof AssistantSource>;

export const AssistantMessage = publish(
  z.object({
    id: Id,
    conversationId: Id,
    role: z.enum(["user", "assistant", "tool"]),
    content: z.string(),
    cards: z.array(AssistantCard),
    sources: z.array(AssistantSource),
    answeredBy: AnsweredBy.nullable().default(null).describe("Null for user and tool messages"),
    usage: RunUsage.nullable().default(null),
    createdAt: Timestamp,
  }),
  "AssistantMessage",
);
export type AssistantMessage = z.infer<typeof AssistantMessage>;
