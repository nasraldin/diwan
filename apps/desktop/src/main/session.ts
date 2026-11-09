import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  ApiError,
  type DeviceCredential,
  type DeviceInfo,
  type RouteDefinition,
  SignInResult,
  TokenPair,
  refreshSession,
  signInWithPassword,
  signOut as signOutRoute,
} from "@diwan/contracts";
import { z } from "zod";

import type { KeyProtector } from "../control-plane/secret-key.js";
import type { ApiAnswer, SessionState, SignInOutcome } from "./api-shapes.js";

/**
 * The owner's session on this Mac (ADR-0014), held by the main process: the page never sees a
 * token. The device key and refresh token are kept encrypted by the Keychain-held key
 * (`safeStorage`) in `session.bin`; the access token only in memory. Every API call the page
 * makes goes through {@link OwnerSession.call}, which refreshes the pair when it expires and
 * signs out when the server ends the session.
 */
const Stored = z.object({
  version: z.literal(1),
  credential: z.object({ deviceId: z.uuid(), deviceKey: z.string().min(1) }),
  refreshToken: z.string().min(1),
  ownerName: z.string(),
});
type Stored = z.infer<typeof Stored>;

export interface OwnerSessionOptions {
  dataDir: string;
  protector: KeyProtector;
  /** This device's name, platform and current language. */
  device: () => DeviceInfo;
  onChange: (state: SessionState) => void;
  fetch?: typeof fetch;
  /** Per request; default 15 s. */
  timeoutMs?: number;
}

/** The request parts a route takes. */
export interface RouteInput {
  params?: Record<string, string>;
  query?: Record<string, string | number>;
  body?: unknown;
}

export class OwnerSession {
  readonly file: string;
  private readonly options: OwnerSessionOptions;
  private serverUrl: string | null = null;
  private stored: Stored | null = null;
  /** A device credential kept after sign-out, so signing in again is not a new device. */
  private credential: DeviceCredential | null = null;
  private access: { token: string; expiresAt: number } | null = null;
  private current: SessionState = { status: "signed_out", reason: null };
  private refreshing: Promise<boolean> | null = null;
  private loaded = false;

  constructor(options: OwnerSessionOptions) {
    this.options = options;
    this.file = join(options.dataDir, "session.bin");
  }

  state(): SessionState {
    return this.current;
  }

  /** The API the session talks to (the embedded control plane's, once it is ready). */
  async setServer(url: string | null): Promise<void> {
    if (url === this.serverUrl) return;
    this.serverUrl = url;
    this.access = null;
    if (url !== null) await this.restore();
  }

  /** Loads the saved session and checks it with a refresh; a dead one signs out. */
  private async restore(): Promise<void> {
    if (!this.loaded) {
      this.loaded = true;
      this.stored = await this.load();
      this.credential = this.stored?.credential ?? null;
    }
    if (this.stored === null) return;
    await this.refresh();
    // Still kept unless the server said the session is over (a down server keeps it).
    const kept = this.stored as Stored | null;
    if (kept !== null) this.set({ status: "signed_in", ownerName: kept.ownerName });
  }

  async signInWithPassword(password: string): Promise<SignInOutcome> {
    const answer = await this.send(signInWithPassword, {
      body: {
        password,
        twoStepCode: null,
        device: this.options.device(),
        credential: this.credential,
      },
    });
    if (answer.status === 200) {
      const result = SignInResult.parse(answer.body);
      const credential: DeviceCredential = {
        deviceId: result.device.id,
        deviceKey: result.deviceKey ?? this.credential?.deviceKey ?? "",
      };
      await this.save({
        version: 1,
        credential,
        refreshToken: result.tokens.refreshToken,
        ownerName: result.owner.preferredName,
      });
      this.useTokens(result.tokens);
      this.set({ status: "signed_in", ownerName: result.owner.preferredName });
      return { ok: true };
    }
    const error = ApiError.safeParse(answer.body);
    const code = error.success ? error.data.code : "internal";
    return {
      ok: false,
      code,
      retryAfterSeconds: error.success ? error.data.retryAfterSeconds : null,
    };
  }

  async signOut(): Promise<void> {
    if (this.access !== null && this.serverUrl !== null) {
      await this.send(signOutRoute, {}, this.access.token).catch(() => undefined);
    }
    await this.forget(null);
  }

  /** A valid access token, refreshed when it is about to expire; null when signed out. */
  async accessToken(): Promise<string | null> {
    if (this.stored === null) return null;
    if (this.access === null || this.access.expiresAt - Date.now() < 60_000) {
      if (!(await this.refresh())) return null;
    }
    return this.access?.token ?? null;
  }

  /**
   * Calls an owner route for the page. A 401 `unauthorized` refreshes once and retries; if the
   * session is gone, the state becomes signed out. `session_locked` signs out too: unlocking
   * needs the passkey (DIW-111), and signing in again with the password is always possible.
   */
  async call(route: RouteDefinition, input: RouteInput): Promise<ApiAnswer> {
    const token = await this.accessToken();
    if (token === null) return this.unauthorized();
    let answer = await this.send(route, input, token);
    if (answer.status === 401) {
      const code = ApiError.safeParse(answer.body).data?.code;
      if (code === "unauthorized" && (await this.refresh())) {
        answer = await this.send(route, input, this.access?.token ?? "");
      }
      if (answer.status === 401) {
        const final = ApiError.safeParse(answer.body).data?.code;
        if (final === "unauthorized" || final === "session_locked") {
          await this.forget(final === "session_locked" ? "locked" : "expired");
        }
      }
    }
    return answer;
  }

  /** The server ended the session (stream closed 4401/4423). */
  async ended(reason: "expired" | "locked"): Promise<void> {
    await this.forget(reason);
  }

  private unauthorized(): ApiAnswer {
    return { status: 401, body: { code: "unauthorized", issues: [], retryAfterSeconds: null } };
  }

  /** One refresh at a time (a token is single use). False when the session is gone. */
  private refresh(): Promise<boolean> {
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<boolean> {
    const stored = this.stored;
    if (stored === null || this.serverUrl === null) return false;
    const answer = await this.send(refreshSession, {
      body: { refreshToken: stored.refreshToken, credential: stored.credential },
    });
    // The server is not reachable or failing: keep the session and try again on the next call.
    if (answer.status >= 500) return false;
    if (answer.status !== 200) {
      await this.forget("expired");
      return false;
    }
    const tokens = TokenPair.parse(answer.body);
    await this.save({ ...stored, refreshToken: tokens.refreshToken });
    this.useTokens(tokens);
    return true;
  }

  private useTokens(tokens: TokenPair): void {
    this.access = { token: tokens.accessToken, expiresAt: Date.parse(tokens.accessExpiresAt) };
  }

  private async forget(reason: "expired" | "locked" | null): Promise<void> {
    this.access = null;
    if (this.stored !== null) this.credential = this.stored.credential;
    this.stored = null;
    await rm(this.file, { force: true });
    this.set({ status: "signed_out", reason });
  }

  private set(state: SessionState): void {
    this.current = state;
    this.options.onChange(state);
  }

  private async load(): Promise<Stored | null> {
    const data = await readFile(this.file).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    if (data === null) return null;
    try {
      const { plainText } = await this.options.protector.decrypt(data);
      return Stored.parse(JSON.parse(plainText));
    } catch {
      // Not readable with this Mac's key (another machine's copy, or damaged): sign in again.
      await rm(this.file, { force: true });
      return null;
    }
  }

  private async save(stored: Stored): Promise<void> {
    this.stored = stored;
    this.credential = stored.credential;
    const encrypted = await this.options.protector.encrypt(JSON.stringify(stored));
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    await writeFile(temporary, encrypted, { mode: 0o600 });
    await rename(temporary, this.file);
  }

  /** One request, parsed with the schema the route documents for its status. */
  private async send(
    route: RouteDefinition,
    input: RouteInput,
    token?: string,
  ): Promise<ApiAnswer> {
    if (this.serverUrl === null) {
      return { status: 503, body: { code: "unavailable", issues: [], retryAfterSeconds: null } };
    }
    const path = route.path.replace(/\{([A-Za-z]+)\}/g, (_match, name: string) => {
      const value = input.params?.[name];
      if (value === undefined) throw new Error(`missing path parameter ${name}`);
      return encodeURIComponent(value);
    });
    const url = new URL(path, this.serverUrl);
    for (const [key, value] of Object.entries(input.query ?? {})) {
      url.searchParams.set(key, String(value));
    }
    let response: Response;
    try {
      response = await (this.options.fetch ?? fetch)(url, {
        method: route.method,
        headers: {
          accept: "application/json",
          ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
          ...(input.body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
        redirect: "manual",
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 15_000),
      });
    } catch {
      // No answer (the server is down or restarting): the page shows it as offline.
      return { status: 503, body: { code: "unavailable", issues: [], retryAfterSeconds: null } };
    }
    const json: unknown = await response.json().catch(() => null);
    const spec = route.responses[response.status];
    const parsed = spec?.schema.safeParse(json);
    if (parsed?.success !== true) {
      return { status: 500, body: { code: "internal", issues: [], retryAfterSeconds: null } };
    }
    return { status: response.status, body: parsed.data };
  }
}
