/**
 * Validation messages are i18n keys, not text: settings screens render straight from these
 * schemas, so the message must be shown in the viewer's language. packages/i18n holds the
 * text for every key listed here (a test there checks it).
 *
 * Zod's own messages ("Too small" …) are not shown to people either: clients map an issue's
 * `code` to a generic i18n message, and use these keys when an issue carries one.
 */
export const ValidationMessage = {
  base64url: "validation.base64url",
  basicModeAnswer: "validation.basicModeAnswer",
  clockTime: "validation.clockTime",
  codeHostBaseUrl: "validation.codeHostBaseUrl",
  criteriaProgress: "validation.criteriaProgress",
  duration: "validation.duration",
  gitSha: "validation.gitSha",
  httpUrl: "validation.httpUrl",
  numericComparison: "validation.numericComparison",
  passwordHash: "validation.passwordHash",
  projectKey: "validation.projectKey",
  scopeRefId: "validation.scopeRefId",
  setupItemsUnique: "validation.setupItemsUnique",
  settingKey: "validation.settingKey",
  settingScope: "validation.settingScope",
  settingUnknown: "validation.settingUnknown",
  settingValue: "validation.settingValue",
  severityForEvent: "validation.severityForEvent",
  sourceFields: "validation.sourceFields",
  timeZone: "validation.timeZone",
  workItemKey: "validation.workItemKey",
} as const;

export type ValidationMessageKey = (typeof ValidationMessage)[keyof typeof ValidationMessage];
