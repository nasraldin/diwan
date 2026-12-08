/**
 * What the desktop reports about the node on this Mac (docs/03 §2.7). Plain data, so it crosses
 * the IPC bridge as is. Text for the owner comes from `@diwan/i18n` by the keys here; this module
 * holds no user-facing strings. The phase and error codes stay the ones the page already shows.
 */

/** The managed parts, in start order. Each needs the ones before it. */
export const COMPONENT_NAMES = ["postgres", "temporal", "server"] as const;
export type ComponentName = (typeof COMPONENT_NAMES)[number];

export const COMPONENT_STATES = [
  "stopped",
  "starting",
  "ready",
  /** A health check failed; restarted once the failures reach the limit. */
  "unhealthy",
  /** Exited or unhealthy; waiting out its backoff, then starting again. */
  "restarting",
  "failed",
  "stopping",
] as const;
export type ComponentState = (typeof COMPONENT_STATES)[number];

export const CONTROL_PLANE_PHASES = [
  "stopped",
  "starting",
  "ready",
  /** Started once; a component is now unhealthy or restarting. */
  "degraded",
  /** Needs the owner: see `error`, then `retry()`. */
  "failed",
  "stopping",
] as const;
export type ControlPlanePhase = (typeof CONTROL_PLANE_PHASES)[number];

/** Every way the control plane can fail; each has `controlPlane.error.<code>` text in EN and AR. */
export const CONTROL_PLANE_ERROR_CODES = [
  /** Another Diwan already runs on this data folder. */
  "data_dir_locked",
  /** The data folder cannot be created or written. */
  "data_dir_unwritable",
  /** A bundled program (Node.js, Temporal, Postgres) is missing from the app. */
  "binary_missing",
  /** The OS key store (macOS Keychain, a Secret Service keyring on Linux) cannot protect the secret key. */
  "secret_key_unavailable",
  /** The secret key file exists but cannot be decrypted; it is never replaced silently. */
  "secret_key_unreadable",
  /** A component did not become ready in time. */
  "start_timeout",
  /** A component kept failing: too many restarts in a short time. */
  "crash_loop",
  /** No free port on 127.0.0.1. */
  "port_unavailable",
  /** A component could not start for another reason; the logs have the detail. */
  "start_failed",
] as const;
export type ControlPlaneErrorCode = (typeof CONTROL_PLANE_ERROR_CODES)[number];

/** The errors whose remedy is in the OS key store: Linux owners get their own text (DIW-889). */
export const KEYRING_ERROR_CODES = ["secret_key_unavailable", "secret_key_unreadable"] as const;
type KeyringErrorCode = (typeof KEYRING_ERROR_CODES)[number];

export type ControlPlaneMessageKey =
  `controlPlane.error.${ControlPlaneErrorCode}` | `controlPlane.error.${KeyringErrorCode}.linux`;

export interface ControlPlaneError {
  code: ControlPlaneErrorCode;
  /** The component it concerns, when there is one. */
  component: ComponentName | null;
  /** `@diwan/i18n` key for the owner-facing text. */
  messageKey: ControlPlaneMessageKey;
}

export interface ComponentStatus {
  name: ComponentName;
  state: ComponentState;
  /** Restarts since the control plane started (or since the last `retry()`). */
  restarts: number;
  lastError: ControlPlaneError | null;
}

export const CONTROL_PLANE_STAGES = [
  "checking",
  "installing",
  "configuring",
  "starting",
  "connecting",
  "ready",
] as const;
export type ControlPlaneStage = (typeof CONTROL_PLANE_STAGES)[number];

export interface ControlPlaneProgress {
  stage: ControlPlaneStage;
  /** Approximate completion percentage (0–100) for background bring-up UI. */
  percent: number;
}

export interface ControlPlaneStatus {
  phase: ControlPlanePhase;
  components: ComponentStatus[];
  /** The API's base URL once the server listens, e.g. `http://127.0.0.1:4310`. */
  serverUrl: string | null;
  error: ControlPlaneError | null;
  /**
   * A first-run setup code is waiting to be shown (docs/14 §3). The code itself is fetched
   * separately, so it never travels in a status that might be logged.
   */
  setupCodeAvailable: boolean;
  /** Live background bring-up stage and approximate percentage, when known. */
  progress?: ControlPlaneProgress;
}

/** The first-run setup code and when it stops working. */
export interface SetupCodeInfo {
  code: string;
  expiresAt: string;
}

export function controlPlaneError(
  code: ControlPlaneErrorCode,
  component: ComponentName | null = null,
  // The renderer compiles this file too, without Node's types: read the platform defensively.
  platform: string = (globalThis as { process?: { platform?: string } }).process?.platform ?? "",
): ControlPlaneError {
  const keyring = (KEYRING_ERROR_CODES as readonly string[]).includes(code);
  const messageKey: ControlPlaneMessageKey =
    keyring && platform === "linux"
      ? `controlPlane.error.${code as KeyringErrorCode}.linux`
      : `controlPlane.error.${code}`;
  return { code, component, messageKey };
}

/** A typed failure: the supervisor turns it into a {@link ControlPlaneError}. */
export class ControlPlaneFailure extends Error {
  readonly code: ControlPlaneErrorCode;
  readonly component: ComponentName | null;

  constructor(
    code: ControlPlaneErrorCode,
    component: ComponentName | null,
    detail: string,
    options?: ErrorOptions,
  ) {
    const where = component === null ? "" : ` (${component})`;
    super(`${code}${where}: ${detail}`, options);
    this.name = "ControlPlaneFailure";
    this.code = code;
    this.component = component;
  }

  toError(): ControlPlaneError {
    return controlPlaneError(this.code, this.component);
  }
}
