import { z } from "zod";

import { Id, Timestamp } from "../primitives.js";
import { publish } from "../registry.js";
import { RunUsage } from "./run.js";

/** What a conversation is about. Unset ids mean the wider context. */
export const AssistantContext = publish(
  z.object({
    workspaceId: Id.nullable(),
    projectId: Id.nullable(),
    workItemId: Id.nullable(),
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
      providerAccountId: Id.nullable(),
      model: z.string().min(1).nullable(),
      tier: AnswerTier,
    })
    .refine(
      (answer) =>
        answer.tier !== "basic" || (answer.providerAccountId === null && answer.model === null),
      {
        message: "Basic mode answers use no provider or model",
      },
    ),
  "AnsweredBy",
);
export type AnsweredBy = z.infer<typeof AnsweredBy>;

/** A rich card in a message; `refId` points to the task, approval or usage it shows. */
export const AssistantCard = publish(
  z.object({
    kind: z.enum(["task", "approval", "confirmation", "usage"]),
    refId: Id.nullable(),
  }),
  "AssistantCard",
);
export type AssistantCard = z.infer<typeof AssistantCard>;

export const AssistantSource = publish(
  z.object({ title: z.string().min(1), uri: z.string().min(1) }),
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
    answeredBy: AnsweredBy.nullable().describe("Null for user and tool messages"),
    usage: RunUsage.nullable(),
    createdAt: Timestamp,
  }),
  "AssistantMessage",
);
export type AssistantMessage = z.infer<typeof AssistantMessage>;
