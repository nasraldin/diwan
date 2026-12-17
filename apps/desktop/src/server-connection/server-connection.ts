import { ApiError, Health, AuthStatus, getAuthStatus, getHealth } from "@diwan/contracts";
import {
  InsecureServerUrlError,
  type TailnetStatus,
  resolveServerUrl,
  tailscaleStatus,
} from "@diwan/runner/transport";
import { probeNode } from "@diwan/api-client/desktop";

/**
 * The checks behind first-run A2 "On my server" (docs/17): the owner types the server's URL,
 * Diwan checks it is safe to use, that a Diwan server answers there and is ready, and whether
 * the next step is creating the owner or signing in. Plain Node (main process), no UI: DIW-111
 * renders the outcome. Routes and schemas come from `@diwan/contracts`, the same definitions
 * the server registers.
 */

/** Why a server cannot be used; DIW-111 shows a message per code. */
export type ServerConnectionErrorCode =
  /** Not an http(s) URL of a server root (no path, query, fragment or user name). */
  | "invalid_url"
  /** Plain http to a host that is neither this machine nor a verified tailnet node (docs/14 §3c). */
  | "insecure_url"
  /** No answer: wrong name or port, the server is down, or the connection timed out. */
  | "unreachable"
  /** https, but the certificate is not trusted (self-signed, expired, wrong name). */
  | "tls_failed"
  /** Something answered, but not a Diwan server (or a redirect). */
  | "not_app_server"
  /** A Diwan server, but its database is down or not migrated yet (health 503). */
  | "not_ready"
  /** The server refused the host name used (add it to APP_ALLOWED_HOSTS) or this origin. */
  | "forbidden";

export class ServerConnectionError extends Error {
  readonly code: ServerConnectionErrorCode;

  constructor(code: ServerConnectionErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ServerConnectionError";
    this.code = code;
  }
}

export interface ServerConnectionOptions {
  /** Defaults to the global fetch (Node's, in the main process). */
  fetch?: typeof fetch;
  /** Per request; default 10 s. */
  timeoutMs?: number;
  /** The local tailscaled's view, for plain-http tailnet URLs; default `tailscale status --json`. */
  tailnet?: () => Promise<TailnetStatus | null>;
}

/** What A2 does next. */
export type ServerCheck =
  | { url: string; version: string; next: "create_owner"; setupCodeRequired: boolean }
  | { url: string; version: string; next: "sign_in" };

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Checks the URL the owner typed and returns the URL to use: https anywhere, plain http only to
 * this machine or to a node the local tailscaled lists (the runner's transport rule,
 * `resolveServerUrl`, ADR-0015). A MagicDNS name on plain http comes back as the node's
 * verified address.
 */
export async function serverUrl(
  input: string,
  tailnet: () => Promise<TailnetStatus | null> = tailscaleStatus,
): Promise<string> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new ServerConnectionError("invalid_url", "not a URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ServerConnectionError("invalid_url", "only http and https URLs");
  }
  if (url.username !== "" || url.password !== "") {
    throw new ServerConnectionError("invalid_url", "a server URL has no user name or password");
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    throw new ServerConnectionError("invalid_url", "a server URL has no path, query or fragment");
  }
  try {
    return (await resolveServerUrl(url.origin, tailnet)).url;
  } catch (error) {
    if (error instanceof InsecureServerUrlError) {
      throw new ServerConnectionError("insecure_url", error.message, { cause: error });
    }
    throw error;
  }
}

const TLS_CODES = /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|HOSTNAME|ALTNAME|^EPROTO$/;

/** The error code of a failed fetch: undici puts the socket's error in `cause`. */
function causeCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    const code = (current as Error & { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = current.cause;
  }
  return "";
}

function throwFetchFailure(error: unknown): never {
  const code = causeCode(error);
  if (TLS_CODES.test(code)) {
    throw new ServerConnectionError("tls_failed", `TLS failed (${code})`, { cause: error });
  }
  const reason = error instanceof Error && error.name === "TimeoutError" ? "timed out" : code;
  throw new ServerConnectionError("unreachable", `no answer (${reason || "network error"})`, {
    cause: error,
  });
}

/** Probe only a verified URL. Keep network and TLS failures distinct from a bad reply. */
async function send(
  url: string,
  route: typeof getAuthStatus | typeof getHealth,
  options: ServerConnectionOptions,
) {
  const signal = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let networkFailure: unknown;
  const guard = { forbidden: false };
  const answer = await probeNode(
    url,
    route,
    async (input, init) => {
      try {
        const response = await (options.fetch ?? fetch)(input, init);
        // The host guard runs before Connect and can return a plain ApiError.
        if (response.status === 403) {
          const error = ApiError.safeParse(
            await response
              .clone()
              .json()
              .catch(() => null),
          );
          guard.forbidden = error.success && error.data.code === "forbidden";
        }
        return response;
      } catch (error) {
        networkFailure = error;
        throw error;
      }
    },
    signal,
  );
  if (signal.aborted || networkFailure !== undefined)
    throwFetchFailure(networkFailure ?? signal.reason);
  if (guard.forbidden || answer.status === 403)
    throw new ServerConnectionError("forbidden", "the server refused this host name or origin");
  return answer;
}

async function readAuth(url: string, options: ServerConnectionOptions) {
  const status = await send(url, getAuthStatus, options);
  const auth = AuthStatus.safeParse(status.body);
  if (status.status !== 200 || !auth.success)
    throw new ServerConnectionError("not_app_server", "invalid auth status");
  return auth.data;
}

export async function authStatus(
  input: string,
  options: ServerConnectionOptions = {},
): Promise<AuthStatus> {
  return readAuth(await serverUrl(input, options.tailnet), options);
}

/** A2 verifies the address once before calling GetHealth and GetAuthStatus. */
export async function checkServer(
  input: string,
  options: ServerConnectionOptions = {},
): Promise<ServerCheck> {
  const url = await serverUrl(input, options.tailnet);
  const answer = await send(url, getHealth, options);
  const health = Health.safeParse(answer.body);
  if (!health.success) throw new ServerConnectionError("not_app_server", "invalid health response");
  if (health.data.status !== "ok" || health.data.database !== "up")
    throw new ServerConnectionError("not_ready", "the server's database is down or not migrated");
  const { version } = health.data;
  const auth = await readAuth(url, options);
  return auth.ownerExists
    ? { url, version, next: "sign_in" }
    : { url, version, next: "create_owner", setupCodeRequired: auth.setupCodeRequired };
}
