import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  ApiError,
  type AuthenticationResponseJSON,
  CreateOwnerResult,
  type DeviceCredential,
  type DeviceInfo,
  PasskeyRegistrationOptions,
  PasskeySignInOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  type RouteDefinition,
  SignInResult,
  TokenPair,
  addPasskey,
  createOwner as createOwnerRoute,
  getPasskeyRegistrationOptions,
  getPasskeySignInOptions,
  refreshSession,
  signInWithPasskey as signInWithPasskeyRoute,
  signInWithPassword,
  signInWithRecoveryCode as signInWithRecoveryCodeRoute,
  signOut as signOutRoute,
} from "@diwan/contracts";
import { z } from "zod";

import type { KeyProtector } from "../control-plane/secret-key.js";
import type {
  ApiAnswer,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  SessionState,
  SignInOutcome,
} from "./api-shapes.js";

/**
 * The owner's session on this Mac (ADR-0014), held by the main process: the page never sees a
 * token. The device key and refresh token are kept encrypted by the Keychain-held key
 * (`safeStorage`) in `session.bin`; the access token only in memory. Every API call the page
 * makes goes through {@link OwnerSession.call}, which refreshes the pair when it expires and
 * signs out when the server ends the session.
 *
 * Signed out, the file keeps the device credential and the owner's preferred name without a
 * refresh token: the next sign-in is a known device (no new-device alert), and Sign in can say
 * "Welcome back, Nasr" after a restart. Passkey ceremonies run in the page (WebAuthn needs a
 * document); the main process keeps each challenge id and sends the page's answer.
 */
const Stored = z.object({
  version: z.literal(1),
  credential: z.object({ deviceId: z.uuid(), deviceKey: z.string().min(1) }),
  /** Null while signed out. */
  refreshToken: z.string().min(1).nullable(),
  ownerName: z.string(),
  /**
   * Where the credential belongs: "this_mac" (the embedded API, whatever port it has) or the
   * server's URL. A credential is never sent to another place. Files from DIW-113 had no
   * field and were the embedded API's.
   */
  place: z.string().min(1).default("this_mac"),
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
  /** Until the saved session has been read and checked against its API. */
  private current: SessionState = { status: "restoring" };
  /** Where the API in use is (see `Stored.place`); null while no place is chosen. */
  private place: string | null = null;
  /**
   * The place the device credential, owner name and session in memory belong to; null when
   * none is held. Kept apart from `place`, which goes null in between when the owner resets
   * the choice (A → none → B), so nothing of A ever reaches B.
   */
  private credentialPlace: string | null = null;
  /** The owner's preferred name from the last sign-in on this Mac, kept after signing out. */
  private ownerName: string | null = null;
  /** The challenge of the passkey ceremony the page is running, by purpose. */
  private readonly challenges = new Map<"register" | "sign_in", string>();
  private refreshing: Promise<boolean> | null = null;
  private loaded = false;

  constructor(options: OwnerSessionOptions) {
    this.options = options;
    this.file = join(options.dataDir, "session.bin");
  }

  state(): SessionState {
    return this.current;
  }

  /**
   * The API the session talks to (the embedded control plane's once it is ready, or a server)
   * and its place: "this_mac" or the server's URL. Moving to another place while signed out
   * forgets the old place's device credential and owner name (never sent elsewhere).
   */
  async setServer(url: string | null, place: string | null): Promise<void> {
    if (url === this.serverUrl && place === this.place) return;
    // Any other place than the one the held credential belongs to: forget it first.
    if (place !== null && this.credentialPlace !== null && place !== this.credentialPlace) {
      await this.leave();
    }
    this.serverUrl = url;
    this.place = place;
    this.access = null;
    if (url !== null) await this.restore();
  }

  /** Forgets everything about the place being left (only while signed out: see Connections). */
  private async leave(): Promise<void> {
    this.credentialPlace = null;
    this.access = null;
    this.stored = null;
    this.credential = null;
    this.ownerName = null;
    this.challenges.clear();
    await rm(this.file, { force: true });
    this.set({ status: "signed_out", reason: null, ownerName: null });
  }

  /** Loads the saved session and checks it with a refresh; a dead one signs out. */
  private async restore(): Promise<void> {
    if (!this.loaded) {
      this.loaded = true;
      let saved = await this.load();
      if (saved !== null && saved.place !== this.place) {
        // Saved for another place (the owner moved this Mac to another Diwan): drop it.
        await rm(this.file, { force: true });
        saved = null;
      }
      this.credential = saved?.credential ?? null;
      this.credentialPlace = saved === null ? null : saved.place;
      this.ownerName = saved?.ownerName ?? null;
      this.stored = saved?.refreshToken === null ? null : saved;
      if (this.stored === null) {
        this.set({ status: "signed_out", reason: null, ownerName: this.ownerName });
      }
    }
    if (this.stored === null) return;
    await this.refresh();
    // Still kept unless the server said the session is over (a down server keeps it).
    const kept = this.stored as Stored | null;
    if (kept !== null) this.set({ status: "signed_in", ownerName: kept.ownerName });
  }

  async signInWithPassword(password: string): Promise<SignInOutcome> {
    const answer = await this.send(signInWithPassword, {
      body: { password, twoStepCode: null, ...this.deviceFields() },
    });
    return this.finishSignIn(answer);
  }

  async signInWithRecoveryCode(recoveryCode: string): Promise<SignInOutcome> {
    const answer = await this.send(signInWithRecoveryCodeRoute, {
      body: { recoveryCode, ...this.deviceFields() },
    });
    return this.finishSignIn(answer);
  }

  /**
   * First run B1: creates the server's owner and signs this Mac in. `setupCode` is the code the
   * server printed (the embedded control plane hands it over itself). The recovery codes go to
   * the page once, for B1c; the server keeps only their hashes.
   */
  async createOwner(
    input: CreateOwnerInput,
    setupCode: string | null,
  ): Promise<CreateOwnerOutcome> {
    const answer = await this.send(createOwnerRoute, {
      body: { ...input, setupCode, ...this.deviceFields() },
    });
    if (answer.status === 201) {
      const result = CreateOwnerResult.parse(answer.body);
      await this.useSignIn(result);
      return { ok: true, recoveryCodes: result.recoveryCodes.codes };
    }
    return { ok: false, ...this.failure(answer) };
  }

  /** Starts a passkey sign-in: the options for `navigator.credentials.get()` in the page. */
  async passkeySignInOptions(): Promise<
    PasskeyOptionsOutcome<PublicKeyCredentialRequestOptionsJSON>
  > {
    const answer = await this.send(getPasskeySignInOptions, {});
    if (answer.status !== 200) return { ok: false, ...this.failure(answer) };
    const { challengeId, options } = PasskeySignInOptions.parse(answer.body);
    this.challenges.set("sign_in", challengeId);
    return { ok: true, options };
  }

  /** Finishes a passkey sign-in with the page's assertion for the last challenge. */
  async signInWithPasskey(response: AuthenticationResponseJSON): Promise<SignInOutcome> {
    const challengeId = this.challenges.get("sign_in");
    if (challengeId === undefined)
      return { ok: false, code: "bad_request", retryAfterSeconds: null };
    this.challenges.delete("sign_in");
    const answer = await this.send(signInWithPasskeyRoute, {
      body: { challengeId, response, ...this.deviceFields() },
    });
    return this.finishSignIn(answer);
  }

  /** B1b: starts adding a passkey (Touch ID) for the signed-in owner. */
  async passkeyRegistrationOptions(): Promise<
    PasskeyOptionsOutcome<PublicKeyCredentialCreationOptionsJSON>
  > {
    const answer = await this.call(getPasskeyRegistrationOptions, {});
    if (answer.status !== 200) return { ok: false, ...this.failure(answer) };
    const { challengeId, options } = PasskeyRegistrationOptions.parse(answer.body);
    this.challenges.set("register", challengeId);
    return { ok: true, options };
  }

  /** B1b: adds the passkey the page created for the last registration challenge. */
  async addPasskey(response: RegistrationResponseJSON): Promise<PasskeyOutcome> {
    const challengeId = this.challenges.get("register");
    if (challengeId === undefined) {
      return { ok: false, code: "bad_request", issues: [], retryAfterSeconds: null };
    }
    this.challenges.delete("register");
    const name = this.options.device().name.slice(0, 64);
    const answer = await this.call(addPasskey, { body: { challengeId, name, response } });
    if (answer.status === 201) return { ok: true };
    return { ok: false, ...this.failure(answer) };
  }

  /** The device part of every sign-in body. */
  private deviceFields(): { device: DeviceInfo; credential: DeviceCredential | null } {
    return { device: this.options.device(), credential: this.credential };
  }

  private async finishSignIn(answer: ApiAnswer): Promise<SignInOutcome> {
    if (answer.status === 200) {
      await this.useSignIn(SignInResult.parse(answer.body));
      return { ok: true };
    }
    const { code, retryAfterSeconds } = this.failure(answer);
    return { ok: false, code, retryAfterSeconds };
  }

  /** Keeps a new sign-in: the device credential, the refresh token and the access token. */
  private async useSignIn(result: SignInResult): Promise<void> {
    const credential: DeviceCredential = {
      deviceId: result.device.id,
      deviceKey: result.deviceKey ?? this.credential?.deviceKey ?? "",
    };
    await this.save({
      version: 1,
      credential,
      refreshToken: result.tokens.refreshToken,
      ownerName: result.owner.preferredName,
      place: this.place ?? "this_mac",
    });
    this.useTokens(result.tokens);
    this.set({ status: "signed_in", ownerName: result.owner.preferredName });
  }

  /** An error answer as the page sees it: the code, its validation issues and when to retry. */
  private failure(answer: ApiAnswer): {
    code: ApiError["code"];
    issues: string[];
    retryAfterSeconds: number | null;
  } {
    const error = ApiError.safeParse(answer.body);
    if (!error.success) return { code: "internal", issues: [], retryAfterSeconds: null };
    return {
      code: error.data.code,
      issues: error.data.issues.map((issue) => issue.message),
      retryAfterSeconds: error.data.retryAfterSeconds,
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
    const refreshToken = stored?.refreshToken ?? null;
    if (stored === null || refreshToken === null || this.serverUrl === null) return false;
    const answer = await this.send(refreshSession, {
      body: { refreshToken, credential: stored.credential },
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
    this.challenges.clear();
    const kept = this.stored;
    this.stored = null;
    if (kept !== null) {
      this.credential = kept.credential;
      // The device stays known; only the session goes.
      await this.write({ ...kept, refreshToken: null });
    }
    this.set({ status: "signed_out", reason, ownerName: this.ownerName });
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
    this.ownerName = stored.ownerName;
    this.credentialPlace = stored.place;
    await this.write(stored);
  }

  private async write(stored: Stored): Promise<void> {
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
