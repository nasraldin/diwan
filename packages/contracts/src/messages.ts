/**
 * Validation messages are i18n keys, not text: settings screens render straight from these
 * schemas, so the message must be shown in the viewer's language. The English and Arabic text
 * for every key lives in packages/i18n, whose tests fail if one is missing.
 *
 * Zod's own messages ("Too small" …) are not shown to people either: clients map an issue's
 * `code` to a generic i18n message, and use these keys when an issue carries one
 * (`validationMessageKey` in @diwan/i18n).
 */
export const ValidationMessage = {
  absolutePath: "validation.absolutePath",
  accessToken: "validation.accessToken",
  base64url: "validation.base64url",
  basicModeAnswer: "validation.basicModeAnswer",
  clockTime: "validation.clockTime",
  codeHostBaseUrl: "validation.codeHostBaseUrl",
  criteriaProgress: "validation.criteriaProgress",
  deviceKey: "validation.deviceKey",
  duration: "validation.duration",
  enrollmentToken: "validation.enrollmentToken",
  gitSha: "validation.gitSha",
  httpUrl: "validation.httpUrl",
  httpsUrl: "validation.httpsUrl",
  localCliAccount: "validation.localCliAccount",
  nothingToUpdate: "validation.nothingToUpdate",
  numericComparison: "validation.numericComparison",
  pauseReason: "validation.pauseReason",
  passwordBreached: "validation.passwordBreached",
  passwordHash: "validation.passwordHash",
  passwordTooLong: "validation.passwordTooLong",
  passwordTooShort: "validation.passwordTooShort",
  previousPath: "validation.previousPath",
  projectKey: "validation.projectKey",
  recoveryCode: "validation.recoveryCode",
  refreshToken: "validation.refreshToken",
  repoPath: "validation.repoPath",
  runnerPublicKey: "validation.runnerPublicKey",
  runnerToolStatus: "validation.runnerToolStatus",
  // Why a machine refused a run (RunnerCommandError codes), carried by a run_refused error.
  runRefusedAtCapacity: "validation.runRefusedAtCapacity",
  runRefusedAuthorizationRequired: "validation.runRefusedAuthorizationRequired",
  runRefusedUnknownAdapter: "validation.runRefusedUnknownAdapter",
  runRefusedUnknownRun: "validation.runRefusedUnknownRun",
  runRefusedInvalidRun: "validation.runRefusedInvalidRun",
  runRefusedWorktreeFailed: "validation.runRefusedWorktreeFailed",
  runRefusedSecretMissing: "validation.runRefusedSecretMissing",
  runRefusedAdapterFailed: "validation.runRefusedAdapterFailed",
  runRefusedRunnerFailed: "validation.runRefusedRunnerFailed",
  runRefusedRunNotReady: "validation.runRefusedRunNotReady",
  runRefusedBranchExists: "validation.runRefusedBranchExists",
  runRefusedGitUnsupported: "validation.runRefusedGitUnsupported",
  ruleIdsUnique: "validation.ruleIdsUnique",
  scopeChain: "validation.scopeChain",
  scopeRefId: "validation.scopeRefId",
  setupCode: "validation.setupCode",
  setupItemsUnique: "validation.setupItemsUnique",
  settingKey: "validation.settingKey",
  settingScope: "validation.settingScope",
  settingUnknown: "validation.settingUnknown",
  settingValue: "validation.settingValue",
  severityForEvent: "validation.severityForEvent",
  timeZone: "validation.timeZone",
  twoStepCode: "validation.twoStepCode",
  twoStepCodeWrong: "validation.twoStepCodeWrong",
  workItemKey: "validation.workItemKey",
  workspaceName: "validation.workspaceName",
} as const;

export type ValidationMessageKey = (typeof ValidationMessage)[keyof typeof ValidationMessage];
