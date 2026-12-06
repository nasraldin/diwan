/**
 * @diwan/runner: the runner daemon that runs agents on a machine (docs/03 §2.4). A library, so
 * the desktop app can embed it, and the `diwan-runner` CLI for launchd/systemd.
 */
export {
  EnrollmentError,
  type EnrollOptions,
  type KeyStores,
  RUNNER_VERSION,
  RunnerDaemon,
  type RunnerDaemonOptions,
  currentOs,
  defaultMachineName,
  enroll,
  keyStoresFor,
} from "./runner.js";
export { type ConnectionState, RunnerConnection } from "./connection.js";
export {
  DEFAULT_HOME,
  HomeFolder,
  type MachineFile,
  PathGuardError,
  WorktreeError,
} from "./home.js";
export { GitFilterError, HardenedGit, UntrustedSandboxError } from "./git.js";
export {
  FileKeyStore,
  KEYCHAIN_SERVICE,
  type KeyStore,
  KeyStoreError,
  MacKeychain,
  SecretServiceKeychain,
  openKeyStore,
} from "./keystore.js";
export { Outbox, OutboxCorruptError, RunOutbox } from "./outbox.js";
export { REDACTED, Redactor } from "./redact.js";
export { RunManager, type RunManagerOptions } from "./runs.js";
export { MIN_GIT_VERSION, type ScanOptions, scanTools } from "./scan.js";
export {
  InsecureServerUrlError,
  type ResolvedServerUrl,
  type TailnetStatus,
  resolveServerUrl,
  tailscaleStatus,
} from "./transport.js";
