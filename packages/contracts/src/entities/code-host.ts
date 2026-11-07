import { z } from "zod";

import { ValidationMessage as M } from "../messages.js";
import { HttpUrl, Id } from "../primitives.js";
import { publish } from "../registry.js";

export const CodeHostKind = publish(z.enum(["github", "gitlab", "local"]), "CodeHostKind");
export type CodeHostKind = z.infer<typeof CodeHostKind>;

export const CodeHostConnectionState = publish(
  z.enum(["connected", "error", "revoked"]),
  "CodeHostConnectionState",
);
export type CodeHostConnectionState = z.infer<typeof CodeHostConnectionState>;

export const RepoVisibility = publish(z.enum(["private", "internal", "public"]), "RepoVisibility");
export type RepoVisibility = z.infer<typeof RepoVisibility>;

const connectionFields = {
  id: Id,
  kind: CodeHostKind,
  baseUrl: HttpUrl.nullable()
    .default(null)
    .describe("api.github.com, gitlab.com or a self-hosted URL; null for local"),
  account: z.string().min(1).describe("Installation, user or group the connection acts for"),
  scopes: z.array(z.string().min(1)),
  state: CodeHostConnectionState,
};

const baseUrlMatchesKind = (connection: { kind: CodeHostKind; baseUrl: string | null }): boolean =>
  (connection.kind === "local") === (connection.baseUrl === null);
const baseUrlMessage = {
  message: M.codeHostBaseUrl,
  path: ["baseUrl"],
};

/** A code host connection as the server stores it, with its secret reference. */
export const CodeHostConnectionRecord = z
  .object({
    ...connectionFields,
    secretRef: z
      .string()
      .min(1)
      .describe("Reference to the encrypted token or app key, server-side"),
  })
  .refine(baseUrlMatchesKind, baseUrlMessage);
export type CodeHostConnectionRecord = z.infer<typeof CodeHostConnectionRecord>;

/** A code host connection as clients see it. */
export const CodeHostConnection = publish(
  z.object(connectionFields).refine(baseUrlMatchesKind, baseUrlMessage),
  "CodeHostConnection",
);
export type CodeHostConnection = z.infer<typeof CodeHostConnection>;

/** Where new repositories go by default for a workspace. */
export const WorkspaceCodeHostDefaults = publish(
  z.object({
    workspaceId: Id,
    defaultHostId: Id,
    defaultOwner: z.string().min(1).describe("User, organisation or group"),
    defaultVisibility: RepoVisibility,
    defaultBranch: z.string().min(1),
  }),
  "WorkspaceCodeHostDefaults",
);
export type WorkspaceCodeHostDefaults = z.infer<typeof WorkspaceCodeHostDefaults>;
