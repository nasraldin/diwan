import {
  ApiError,
  AuthStatus,
  type CreateOwnerRequest,
  CreateOwnerResult,
  Health,
  type RouteDefinition,
  createOwner as createOwnerRoute,
  getAuthStatus,
  getHealth,
} from "@diwan/contracts";
import {
  InsecureServerUrlError,
  type TailnetStatus,
  resolveServerUrl,
  tailscaleStatus,
} from "@diwan/runner/transport";
import type { z } from "zod";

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
  | "not_diwan"
  /** A Diwan server, but its database is down or not migrated yet (health 503). */
  | "not_ready"
  /** The server refused the host name used (add it to DIWAN_ALLOWED_HOSTS) or this origin. */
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

/** One answer, parsed with the schema the route documents for its status. */
export type RouteAnswer<R extends RouteDefinition> = {
  [S in keyof R["responses"] & number]: {
    status: S;
    body: R["responses"][S] extends { schema: infer Schema extends z.ZodType }
      ? z.output<Schema>
      : never;
  };
}[keyof R["responses"] & number];

/**
 * Calls a parameterless route on `baseUrl` and parses the answer with its contract. `baseUrl`
 * goes through the transport rule ({@link serverUrl}) first, so no request (a password, a setup
 * code) ever leaves on a URL that rule refuses. A network
 * failure, a status the route does not document, or a body that breaks its schema is a
 * {@link ServerConnectionError}; a documented status (errors included) is returned.
 */
export async function callRoute<R extends RouteDefinition>(
  baseUrl: string,
  route: R,
  body: unknown,
  options: ServerConnectionOptions = {},
): Promise<RouteAnswer<R>> {
  return send(await serverUrl(baseUrl, options.tailnet), route, body, options);
}

/** {@link callRoute} on a URL that already passed {@link serverUrl}; sends no credentials. */
async function send<R extends RouteDefinition>(
  url: string,
  route: R,
  body: unknown,
  options: ServerConnectionOptions,
): Promise<RouteAnswer<R>> {
  const doFetch = options.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(new URL(route.path, url), {
      method: route.method,
      headers: {
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      // A redirect could move the request off the URL that passed the transport check.
      redirect: "manual",
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    const code = causeCode(error);
    if (TLS_CODES.test(code)) {
      throw new ServerConnectionError("tls_failed", `TLS failed (${code})`, { cause: error });
    }
    const reason = error instanceof Error && error.name === "TimeoutError" ? "timed out" : code;
    throw new ServerConnectionError("unreachable", `no answer (${reason || "network error"})`, {
      cause: error,
    });
  }
  const spec = route.responses[response.status];
  let json: unknown;
  try {
    json = await response.json();
  } catch (error) {
    // The timeout covers the body too: a server that stalls after its headers is unreachable.
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ServerConnectionError("unreachable", "no answer (timed out)", { cause: error });
    }
    throw new ServerConnectionError("not_diwan", `${String(response.status)} without JSON`, {
      cause: error,
    });
  }
  // The request guard can refuse any route (403 forbidden, docs/03 §2.1), whatever it answers
  // otherwise: that is a reachable Diwan server that does not accept this host name or origin.
  if (response.status === 403) {
    const apiError = ApiError.safeParse(json);
    if (apiError.success && apiError.data.code === "forbidden") {
      throw new ServerConnectionError("forbidden", "the server refused this host name or origin");
    }
  }
  if (spec === undefined) {
    throw new ServerConnectionError("not_diwan", `unexpected status ${String(response.status)}`);
  }
  const parsed = spec.schema.safeParse(json);
  if (!parsed.success) {
    throw new ServerConnectionError(
      "not_diwan",
      `${String(response.status)} does not match the contract`,
    );
  }
  return { status: response.status, body: parsed.data } as RouteAnswer<R>;
}

/**
 * A2's check: URL rule, then `GET /v1/health` (a Diwan server, database up and migrated), then
 * `GET /v1/auth/status` (create the owner, with or without the setup code, or sign in).
 */
export async function checkServer(
  input: string,
  options: ServerConnectionOptions = {},
): Promise<ServerCheck> {
  // One transport check for the whole probe; neither request carries a credential.
  const url = await serverUrl(input, options.tailnet);
  const health = await send(url, getHealth, undefined, options);
  if (health.status === 503) {
    throw new ServerConnectionError("not_ready", "the server's database is down or not migrated");
  }
  if (health.status !== 200) {
    throw new ServerConnectionError("not_diwan", `health answered ${String(health.status)}`);
  }
  const { version } = Health.parse(health.body);
  const status = await send(url, getAuthStatus, undefined, options);
  if (status.status !== 200) {
    throw new ServerConnectionError("not_diwan", `auth status answered ${String(status.status)}`);
  }
  const auth = AuthStatus.parse(status.body);
  return auth.ownerExists
    ? { url, version, next: "sign_in" }
    : { url, version, next: "create_owner", setupCodeRequired: auth.setupCodeRequired };
}

/** What `createOwner` answered: the new owner signed in on this device, or why not. */
export type CreateOwnerOutcome =
  { ok: true; result: CreateOwnerResult } | { ok: false; status: number; error: ApiError };

/**
 * Creates the owner on a server `checkServer` accepted (`url` is its result's URL): B1 sends
 * the owner's details with the setup code the server printed. 403 `setup_code_required` means a
 * missing, wrong or expired code; 409 `owner_exists` that someone else was first.
 */
export async function createOwner(
  url: string,
  request: z.input<typeof CreateOwnerRequest>,
  options: ServerConnectionOptions = {},
): Promise<CreateOwnerOutcome> {
  const answer = await callRoute(url, createOwnerRoute, request, options);
  if (answer.status === 201) return { ok: true, result: CreateOwnerResult.parse(answer.body) };
  return { ok: false, status: answer.status, error: ApiError.parse(answer.body) };
}
