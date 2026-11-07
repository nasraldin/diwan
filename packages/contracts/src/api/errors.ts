import { z } from "zod";

import { publish } from "../registry.js";

/** What went wrong, for clients to branch on. Clients show text from `packages/i18n`. */
export const ApiErrorCode = publish(
  z.enum(["bad_request", "not_found", "unavailable", "internal"]),
  "ApiErrorCode",
  {
    extensible: true,
    description:
      "bad_request: the request failed validation (see issues). not_found: no such resource or route. unavailable: the database or another dependency is down; retry later. internal: a server fault, logged on the server.",
  },
);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

/** One validation problem in a request. */
export const ApiIssue = publish(
  z.object({
    path: z.array(z.string()).describe('Where the problem is, e.g. ["query", "limit"]'),
    message: z
      .string()
      .regex(/^validation\.[A-Za-z_.]+$/)
      .describe("i18n key in packages/i18n (validation.*), never English text"),
  }),
  "ApiIssue",
);
export type ApiIssue = z.infer<typeof ApiIssue>;

/** Body of every error response. */
export const ApiError = publish(
  z.object({
    code: ApiErrorCode,
    issues: z.array(ApiIssue).default([]).describe("Set when code is bad_request"),
  }),
  "ApiError",
);
export type ApiError = z.infer<typeof ApiError>;
