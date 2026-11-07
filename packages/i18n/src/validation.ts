import { type MessageKey, isMessageKey } from "./catalogs.js";

/** Zod 4 issue codes, each with a generic message under `validation.issue.<code>`. */
export const issueCodes = [
  "invalid_type",
  "too_small",
  "too_big",
  "invalid_format",
  "not_multiple_of",
  "unrecognized_keys",
  "invalid_union",
  "invalid_key",
  "invalid_element",
  "invalid_value",
  "custom",
] as const;
export type IssueCode = (typeof issueCodes)[number];

/** The part of a Zod issue this needs, so callers need not depend on Zod. */
export interface IssueLike {
  readonly code: string;
  readonly message?: string;
}

/**
 * The message key to show for a validation issue. Schemas in @diwan/contracts put an i18n key
 * (`validation.clockTime`) in the issue message; other issues carry Zod's English text, which
 * is never shown, so they get the generic message for their code.
 */
export function validationMessageKey(issue: IssueLike): MessageKey {
  const { message } = issue;
  if (message !== undefined && message.startsWith("validation.") && isMessageKey(message)) {
    return message;
  }
  const code = (issueCodes as readonly string[]).includes(issue.code) ? issue.code : "custom";
  return `validation.issue.${code as IssueCode}`;
}
