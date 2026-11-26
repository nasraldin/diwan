import { AuthStatus, getAuthStatus } from "@repo/contracts";

import {
  type ServerCheck,
  ServerConnectionError,
  type ServerConnectionOptions,
  callRoute,
  checkServer,
} from "../server-connection/server-connection.js";
import type { ConnectionState, ServerCheckOutcome } from "./api-shapes.js";
import type { Connection, Preferences } from "./preferences-schema.js";

/** The part of the embedded control plane the connection drives. */
export interface EmbeddedPlane {
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  /** The API's URL while it is ready (or degraded); null otherwise. */
  serverUrl(): string | null;
  /** The first-run setup code while it is valid. */
  setupCode(): { code: string } | null;
}

export interface ConnectionsOptions {
  preferences: {
    get(): Promise<Preferences>;
    setConnection(connection: Connection | null): Promise<Preferences>;
  };
  embedded: EmbeddedPlane;
  /**
   * Points the session and the event stream at an API (null: none) and says which place it is:
   * "this_mac" or the server's URL (null with no choice yet).
   */
  onServerUrl: (url: string | null, place: string | null) => void;
  onChange: (state: ConnectionState) => void;
  /**
   * Whether the owner is signed in on this Mac, or a saved session is still being checked: then
   * the place Moca Studio runs does not change here.
   */
  signedIn: () => boolean;
  /** A start of the embedded control plane that threw (failures it reports are its status). */
  onError: (error: unknown) => void;
  server?: ServerConnectionOptions;
  check?: typeof checkServer;
}

/**
 * Where this Mac's Moca Studio runs (first run A2, docs/17 §3): the embedded control plane, started
 * only once the owner picks "On this Mac", or a server the owner runs, checked with
 * `checkServer` (transport rule, health, owner or not) before it is used. The choice is kept in
 * `preferences.json`. Changing it while signed in is refused: moving a Moca Studio is Settings → Moca Studio
 * server (§10), not first run.
 */
export class Connections {
  private readonly options: ConnectionsOptions;
  private current: Connection | null = null;

  constructor(options: ConnectionsOptions) {
    this.options = options;
  }

  /** Resumes the saved choice at launch. */
  async start(): Promise<void> {
    this.current = (await this.options.preferences.get()).connection;
    this.apply();
  }

  state(): ConnectionState {
    const connection = this.current;
    if (connection === null) return { kind: "none" };
    if (connection.kind === "this_mac") return { kind: "this_mac" };
    return { kind: "server", url: connection.url, host: new URL(connection.url).host };
  }

  /** A2 "Check connection": the URL rule, a Moca Studio server answering, and owner or not. */
  async check(input: string): Promise<ServerCheckOutcome> {
    try {
      return toOutcome(await (this.options.check ?? checkServer)(input, this.options.server));
    } catch (error) {
      if (error instanceof ServerConnectionError) return { ok: false, code: error.code };
      throw error;
    }
  }

  /** A2 "On this Mac": starts the embedded control plane (and keeps it for the next launch). */
  async useThisMac(): Promise<ConnectionState> {
    this.refuseWhileSignedIn();
    if (this.current?.kind === "this_mac") return this.state();
    await this.set({ kind: "this_mac" });
    return this.state();
  }

  /** A2 "On my server": checks the URL again, then uses that server. */
  async useServer(input: string): Promise<ServerCheckOutcome> {
    this.refuseWhileSignedIn();
    const outcome = await this.check(input);
    if (outcome.ok) await this.set({ kind: "server", url: outcome.url });
    return outcome;
  }

  /** A1 "I already have a server" / A2 "Use a different server": no choice yet. */
  async reset(): Promise<ConnectionState> {
    this.refuseWhileSignedIn();
    await this.set(null);
    return this.state();
  }

  /** Create the owner or sign in, on the API in use; null while it cannot be reached. */
  async authStatus(): Promise<AuthStatus | null> {
    const url = this.apiUrl();
    if (url === null) return null;
    try {
      const answer = await callRoute(url, getAuthStatus, undefined, this.options.server);
      return answer.status === 200 ? AuthStatus.parse(answer.body) : null;
    } catch (error) {
      if (error instanceof ServerConnectionError) return null;
      throw error;
    }
  }

  /**
   * The setup code creating the owner needs: the embedded control plane's own (the owner never
   * types it here), or null on a server (the owner types the one the server printed).
   */
  embeddedSetupCode(): string | null {
    return this.current?.kind === "this_mac"
      ? (this.options.embedded.setupCode()?.code ?? null)
      : null;
  }

  /** The API in use: the embedded one once ready, or the server's URL. */
  apiUrl(): string | null {
    const connection = this.current;
    if (connection === null) return null;
    return connection.kind === "server" ? connection.url : this.options.embedded.serverUrl();
  }

  private refuseWhileSignedIn(): void {
    if (this.options.signedIn()) {
      throw new Error("refused: signed in; move Moca Studio from Settings instead");
    }
  }

  private async set(next: Connection | null): Promise<void> {
    const previous = this.current;
    await this.options.preferences.setConnection(next);
    this.current = next;
    if (previous?.kind === "this_mac" && next?.kind !== "this_mac") {
      // Only before an owner exists (refused while signed in): nothing on it to keep running.
      await this.options.embedded.stop();
    }
    this.apply();
  }

  private apply(): void {
    const connection = this.current;
    this.options.onChange(this.state());
    if (connection?.kind === "server") {
      this.options.onServerUrl(connection.url, connection.url);
      return;
    }
    // The embedded API's URL reaches the session through the control plane's status updates.
    this.options.onServerUrl(this.options.embedded.serverUrl(), placeOf(connection));
    // Not awaited: the window follows its progress (controlPlane.phase.*) and B1 waits for it.
    if (connection?.kind === "this_mac") {
      this.options.embedded.start().catch(this.options.onError);
    }
  }
}

/** "this_mac", the server's URL, or null with no choice yet (`Stored.place` in session.ts). */
export function placeOf(connection: Connection | null): string | null {
  if (connection === null) return null;
  return connection.kind === "this_mac" ? "this_mac" : connection.url;
}

function toOutcome(check: ServerCheck): ServerCheckOutcome {
  return check.next === "sign_in"
    ? { ok: true, url: check.url, next: "sign_in", setupCodeRequired: false }
    : {
        ok: true,
        url: check.url,
        next: "create_owner",
        setupCodeRequired: check.setupCodeRequired,
      };
}
