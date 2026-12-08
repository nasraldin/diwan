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
  RecoveryCodeSet,
  refreshSession,
  regenerateRecoveryCodes as regenerateRecoveryCodesRoute,
  signInWithPasskey as signInWithPasskeyRoute,
  signInWithPassword,
  signInWithRecoveryCode as signInWithRecoveryCodeRoute,
  signOut as signOutRoute,
} from "@diwan/contracts";
import { z } from "zod";

import { socketFetch } from "../node/socket.js";
import { serverUrl as checkTransport } from "../server-connection/server-connection.js";

import type { KeyProtector } from "./key-protector.js";
import type {
  ApiAnswer,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  Refusal,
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
  /** The owner has a passkey bound to this device (Sign in leads with Touch ID only then). */
  passkeyHere: z.boolean().default(false),
  /**
   * Quick-start passphrase the owner never saw, kept only in this encrypted file so Sign out
   * and idle lock can Continue on this Mac. Null after a password the owner chose, or never set.
   */
  localUnlockSecret: z.string().min(1).nullable().default(null),
});
type Stored = z.infer<typeof Stored>;

export interface OwnerSessionOptions {
  dataDir: string;
  protector: KeyProtector;
  /** This device's name, platform and current language. */
  device: () => DeviceInfo;
  onChange: (state: SessionState) => void;
  /**
   * Records, atomically, that this Mac created the owner of `place` (first-run progress:
   * codes shown here, not yet saved; R3-1). Awaited before createOwner answers; a failure
   * fails the create visibly instead of going on without the record.
   */
  onOwnerCreated?: (place: string) => Promise<void>;
  /**
   * Notes, before the request goes out, that this Mac is creating the owner of `place`
   * ("creating" intent, R4-3): if the app dies between the server's commit and the final
   * record, the resume still knows the owner may be its own (sign in, new codes shown).
   */
  onCreating?: (place: string) => Promise<void>;
  /** Clears the intent after a definite refusal (nothing was created by this Mac). */
  onCreateRefused?: (place: string) => Promise<void>;
  fetch?: typeof fetch;
  /** Per request; default 15 s. Password and recovery sign-in use a longer budget. */
  timeoutMs?: number;
  /**
   * The transport rule (docs/14 §3c, ADR-0015), checked before a request leaves: https
   * anywhere, plain http only to loopback or a node the local tailscaled (TUN mode) lists.
   * Throws when the URL is refused. Default: the A2 check's {@link checkTransport}.
   */
  transport?: (url: string) => Promise<unknown>;
}

/** How long a plain-http tailnet URL stays verified before tailscaled is asked again. */
const TRANSPORT_RECHECK_MS = 30_000;

/**
 * Argon2id (64 MiB, 3 passes) can take well past the ordinary 15 s request budget when the host
 * is under memory pressure (several e2e nodes left running after quit). Sign-in must wait.
 */
const PASSWORD_WORK_MS = 90_000;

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
  /** Set for the node on this Mac: requests go over its socket, not the published URL. */
  private localFetch: typeof fetch | null = null;
  /** The URL that last passed the transport rule, and when. */
  private transportVerified: { url: string; at: number } | null = null;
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
  /**
   * Bumped whenever the API or place changes: an answer to a request sent under an older
   * generation (a refresh or sign-in still in flight when the owner moved to another place)
   * is dropped, never saved or used (S1).
   */
  private generation = 0;
  /** setServer calls run one after another. */
  private changing: Promise<void> = Promise.resolve();
  /**
   * The place where this window's last owner creation went unanswered (timeout, network): the
   * server may have created the owner. Only then does `owner_exists` mean "ours" (N2).
   */
  private unansweredCreate: string | null = null;
  /** A saved session is being checked against its API (see {@link checking}). */
  private checkingSaved = false;
  /** The owner's preferred name from the last sign-in on this Mac, kept after signing out. */
  private ownerName: string | null = null;
  /** Whether the owner has a passkey bound to this device (kept after signing out). */
  private passkeyHere = false;
  /**
   * Quick-start unlock secret kept after signing out (never sent to the page). Null when the
   * owner chose a password or never used quick start.
   */
  private localUnlockSecret: string | null = null;
  /** Set for one createOwner when quick start asks to remember the generated passphrase. */
  private pendingLocalUnlockSecret: string | null = null;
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
   * The node on this Mac is reached over its socket. A server the owner runs clears it, and
   * requests use the published URL.
   */
  setLocalSocket(path: string | null): void {
    this.localFetch = path === null ? null : socketFetch(path);
  }

  /**
   * The API the session talks to (the node on this Mac once it is ready, or a server) and its
   * place: "this_mac" or the server's URL. Moving to another place while signed out forgets the
   * old place's device credential and owner name (never sent elsewhere).
   */
  setServer(url: string | null, place: string | null): Promise<void> {
    const run = async () => {
      if (url === this.serverUrl && place === this.place) return;
      this.generation += 1;
      // Any other place than the one the held credential belongs to: forget it first.
      if (place !== null && this.credentialPlace !== null && place !== this.credentialPlace) {
        await this.leave();
      }
      this.serverUrl = url;
      this.place = place;
      this.access = null;
      if (url !== null) await this.restore();
    };
    this.changing = this.changing.then(run, run);
    return this.changing;
  }

  /** True while a saved session is being checked: where Diwan runs must not change then. */
  checking(): boolean {
    return this.checkingSaved;
  }

  /** Forgets everything about the place being left (only while signed out: see Connections). */
  private async leave(): Promise<void> {
    this.generation += 1;
    this.refreshing = null;
    this.credentialPlace = null;
    this.access = null;
    this.stored = null;
    this.credential = null;
    this.ownerName = null;
    this.challenges.clear();
    await rm(this.file, { force: true });
    this.passkeyHere = false;
    this.localUnlockSecret = null;
    this.pendingLocalUnlockSecret = null;
    this.set({
      status: "signed_out",
      reason: null,
      ownerName: null,
      passkeyHere: false,
      localUnlock: false,
    });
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
      this.passkeyHere = saved?.passkeyHere ?? false;
      this.localUnlockSecret = saved?.localUnlockSecret ?? null;
      this.stored = saved?.refreshToken === null ? null : saved;
      if (this.stored === null) {
        this.set({
          status: "signed_out",
          reason: null,
          ownerName: this.ownerName,
          passkeyHere: this.passkeyHere,
          localUnlock: this.localUnlockSecret !== null,
        });
      }
    }
    if (this.stored === null) return;
    const generation = this.generation;
    this.checkingSaved = true;
    try {
      await this.refresh();
    } finally {
      this.checkingSaved = false;
    }
    if (generation !== this.generation) return;
    // Still kept unless the server said the session is over (a down server keeps it).
    const kept = this.stored as Stored | null;
    if (kept !== null) this.set({ status: "signed_in", ownerName: kept.ownerName });
  }

  /** `twoStepCode` after the server answered `totp_required`. */
  async signInWithPassword(
    password: string,
    twoStepCode: string | null = null,
  ): Promise<SignInOutcome> {
    const generation = this.generation;
    const answer = await this.send(
      signInWithPassword,
      { body: { password, twoStepCode, ...this.deviceFields() } },
      undefined,
      PASSWORD_WORK_MS,
    );
    // A password the owner typed: drop any machine-held quick-start secret.
    return this.finishSignIn(answer, generation, { localUnlockSecret: null });
  }

  /**
   * Re-enters after Sign out / idle lock when quick start left a Keychain-held unlock secret
   * (the owner never chose a password). The secret never leaves the main process.
   */
  async continueLocalUnlock(): Promise<SignInOutcome> {
    const secret = this.localUnlockSecret;
    if (secret === null) {
      return { ok: false, code: "unauthorized", retryAfterSeconds: null };
    }
    const generation = this.generation;
    const answer = await this.send(
      signInWithPassword,
      { body: { password: secret, twoStepCode: null, ...this.deviceFields() } },
      undefined,
      PASSWORD_WORK_MS,
    );
    return this.finishSignIn(answer, generation, { localUnlockSecret: secret });
  }

  async signInWithRecoveryCode(recoveryCode: string): Promise<SignInOutcome> {
    const generation = this.generation;
    const answer = await this.send(
      signInWithRecoveryCodeRoute,
      { body: { recoveryCode, ...this.deviceFields() } },
      undefined,
      PASSWORD_WORK_MS,
    );
    return this.finishSignIn(answer, generation);
  }

  private async finishCreatedOwner(
    result: CreateOwnerResult,
    generation: number,
  ): Promise<CreateOwnerOutcome> {
    try {
      await this.options.onOwnerCreated?.(this.place ?? "this_mac");
    } catch {
      // The owner exists but this Mac could not note it: keep no session, and treat a retry
      // like a lost answer (sign in with the same password, new codes).
      this.unansweredCreate = this.place;
      this.pendingLocalUnlockSecret = null;
      return { ok: false, code: "internal", issues: [], retryAfterSeconds: null };
    }
    const unlock = this.pendingLocalUnlockSecret;
    this.pendingLocalUnlockSecret = null;
    await this.useSignIn(result, generation, { localUnlockSecret: unlock });
    if (generation !== this.generation) return { ...this.moved(), issues: [] };
    return { ok: true, recoveryCodes: result.recoveryCodes.codes };
  }

  private async recoverLostCreate(
    input: CreateOwnerInput,
    place: string,
  ): Promise<CreateOwnerOutcome> {
    const unlock = this.pendingLocalUnlockSecret;
    const generation = this.generation;
    const answer = await this.send(
      signInWithPassword,
      { body: { password: input.password, twoStepCode: null, ...this.deviceFields() } },
      undefined,
      PASSWORD_WORK_MS,
    );
    if (generation !== this.generation) return { ...this.moved(), issues: [] };
    if (answer.status !== 200) {
      // The lost request may have committed with the password typed then: the owner may be
      // ours, so the intent stays and the page asks for that password (not "another device").
      this.unansweredCreate = this.place;
      const { code, retryAfterSeconds } = this.failure(answer);
      return {
        ok: false,
        code: code === "too_many_attempts" ? code : "unauthorized",
        issues: [],
        retryAfterSeconds,
      };
    }
    // This window created that owner: note it before any code is replaced (R4-2), so a
    // failed write stops here with the old codes still valid and no session kept.
    try {
      await this.options.onOwnerCreated?.(place);
    } catch {
      this.pendingLocalUnlockSecret = null;
      await this.signOut();
      this.unansweredCreate = this.place;
      return { ok: false, code: "internal", issues: [], retryAfterSeconds: null };
    }
    this.pendingLocalUnlockSecret = null;
    await this.useSignIn(SignInResult.parse(answer.body), generation, {
      localUnlockSecret: unlock,
    });
    if (generation !== this.generation) return { ...this.moved(), issues: [] };
    const codes = await this.regenerateRecoveryCodes();
    if (codes.ok) return { ok: true, recoveryCodes: codes.codes };
    return codes;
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
    const generation = this.generation;
    const place = this.place ?? "this_mac";
    const { rememberLocalUnlock, ...owner } = input;
    this.pendingLocalUnlockSecret = rememberLocalUnlock === true ? owner.password : null;
    try {
      await this.options.onCreating?.(place);
    } catch {
      // Without the intent noted, a crash after the server's commit could not be recovered.
      this.pendingLocalUnlockSecret = null;
      return { ok: false, code: "internal", issues: [], retryAfterSeconds: null };
    }
    const answer = await this.send(
      createOwnerRoute,
      { body: { ...owner, setupCode, ...this.deviceFields() } },
      undefined,
      PASSWORD_WORK_MS,
    );
    if (generation !== this.generation) {
      this.pendingLocalUnlockSecret = null;
      return { ...this.moved(), issues: [] };
    }
    if (answer.status === 201) {
      return this.finishCreatedOwner(CreateOwnerResult.parse(answer.body), generation);
    }
    const refusal = this.failure(answer);
    const lostEarlier = this.unansweredCreate !== null && this.unansweredCreate === this.place;
    // No answer at all: the server may have created the owner (S5).
    this.unansweredCreate = refusal.code === "unavailable" ? this.place : null;
    // owner_exists right after this window's own create went unanswered (S5, N2): it is ours,
    // so the same password signs in and new codes replace the ones never shown. Any other
    // owner_exists (an owner made on another device, whose codes may be saved there) is left
    // alone: the owner signs in, and the codes are not rotated.
    if (refusal.code === "owner_exists" && lostEarlier) {
      return this.recoverLostCreate(input, place);
    }
    // A definite answer that this Mac created nothing: the intent goes (an unanswered request
    // keeps it, since the server may have committed).
    if (refusal.code !== "unavailable") {
      this.pendingLocalUnlockSecret = null;
      try {
        await this.options.onCreateRefused?.(place);
      } catch {
        // A stale intent could later make a resume treat someone else's owner as ours.
        return { ok: false, code: "internal", issues: [], retryAfterSeconds: null };
      }
    }
    return { ok: false, ...refusal };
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
    const generation = this.generation;
    const answer = await this.send(signInWithPasskeyRoute, {
      body: { challengeId, response, ...this.deviceFields() },
    });
    return this.finishSignIn(answer, generation);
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
  /**
   * Ten new recovery codes; the old ones stop working (step-up: a sign-in in the last 10
   * minutes, else `reauth_required`). First run uses it when the codes shown at B1 were lost.
   */
  async regenerateRecoveryCodes(): Promise<{ ok: true; codes: string[] } | Refusal> {
    const answer = await this.call(regenerateRecoveryCodesRoute, {});
    if (answer.status === 200) return { ok: true, codes: RecoveryCodeSet.parse(answer.body).codes };
    return { ok: false, ...this.failure(answer) };
  }

  async addPasskey(response: RegistrationResponseJSON): Promise<PasskeyOutcome> {
    const challengeId = this.challenges.get("register");
    if (challengeId === undefined) {
      return { ok: false, code: "bad_request", issues: [], retryAfterSeconds: null };
    }
    this.challenges.delete("register");
    const name = this.options.device().name.slice(0, 64);
    const answer = await this.call(addPasskey, { body: { challengeId, name, response } });
    if (answer.status === 201) {
      if (this.stored !== null) await this.save({ ...this.stored, passkeyHere: true });
      return { ok: true };
    }
    return { ok: false, ...this.failure(answer) };
  }

  /** The device part of every sign-in body. */
  private deviceFields(): { device: DeviceInfo; credential: DeviceCredential | null } {
    return { device: this.options.device(), credential: this.credential };
  }

  private async finishSignIn(
    answer: ApiAnswer,
    generation: number,
    unlock?: { localUnlockSecret: string | null },
  ): Promise<SignInOutcome> {
    if (generation !== this.generation) return this.moved();
    if (answer.status === 200) {
      await this.useSignIn(SignInResult.parse(answer.body), generation, unlock);
      if (generation !== this.generation) return this.moved();
      return { ok: true };
    }
    const { code, retryAfterSeconds } = this.failure(answer);
    return { ok: false, code, retryAfterSeconds };
  }

  /** A sign-in answered after the owner moved to another place: dropped, never kept. */
  private moved(): { ok: false; code: "unavailable"; retryAfterSeconds: null } {
    return { ok: false, code: "unavailable", retryAfterSeconds: null };
  }

  /** Keeps a new sign-in: the device credential, the refresh token and the access token. */
  private async useSignIn(
    result: SignInResult,
    generation: number = this.generation,
    unlock?: { localUnlockSecret: string | null },
  ): Promise<void> {
    const credential: DeviceCredential = {
      deviceId: result.device.id,
      deviceKey: result.deviceKey ?? this.credential?.deviceKey ?? "",
    };
    const localUnlockSecret =
      unlock?.localUnlockSecret !== undefined ? unlock.localUnlockSecret : this.localUnlockSecret;
    const stored: Stored = {
      version: 1,
      credential,
      refreshToken: result.tokens.refreshToken,
      ownerName: result.owner.preferredName,
      place: this.place ?? "this_mac",
      // Touch ID credentials are bound to this device (a synced passkey has no device).
      passkeyHere: result.owner.passkeys.some(
        (passkey) => passkey.deviceId === result.device.id || passkey.deviceType === "multiDevice",
      ),
      localUnlockSecret,
    };
    if (!(await this.save(stored, generation)) || generation !== this.generation) return;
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
    const generation = this.generation;
    const token = await this.accessToken();
    // A token is only ever sent to the place it came from (S1).
    if (token === null || generation !== this.generation) return this.unauthorized();
    const answer = await this.send(route, input, token);
    if (generation !== this.generation) return this.unauthorized();
    if (answer.status !== 401) return answer;
    return this.handleUnauthorized(route, input, generation, answer);
  }

  /**
   * A 401 for a call made in `generation`: refresh once and retry `unauthorized`; a session
   * the server still refuses is forgotten. If the place changed meanwhile, the answer is only
   * "unauthorized" for this call: the new place's session is never touched (N1).
   */
  private async handleUnauthorized(
    route: RouteDefinition,
    input: RouteInput,
    generation: number,
    first: ApiAnswer,
  ): Promise<ApiAnswer> {
    let answer = first;
    const code = ApiError.safeParse(answer.body).data?.code;
    if (code === "unauthorized") {
      const refreshed = await this.refresh();
      // The place changed meanwhile: only this call is refused (N1).
      if (generation !== this.generation) return this.unauthorized();
      // A refused refresh has already signed out; a failing server keeps the session for the
      // next call (doRefresh).
      if (!refreshed) return answer;
      // The retry goes only to the place the refreshed token came from (N1).
      answer = await this.send(route, input, this.access?.token ?? "");
      if (generation !== this.generation) return this.unauthorized();
    }
    if (answer.status !== 401) return answer;
    const final = ApiError.safeParse(answer.body).data?.code;
    if (final === "unauthorized" || final === "session_locked") {
      await this.forget(final === "session_locked" ? "locked" : "expired");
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
    const generation = this.generation;
    const answer = await this.send(refreshSession, {
      body: { refreshToken, credential: stored.credential },
    });
    // The place changed while this was in flight: the answer belongs to the old one (S1).
    if (generation !== this.generation) return false;
    // The server is not reachable or failing: keep the session and try again on the next call.
    if (answer.status >= 500) return false;
    if (answer.status !== 200) {
      await this.forget("expired");
      return false;
    }
    const tokens = TokenPair.parse(answer.body);
    if (!(await this.save({ ...stored, refreshToken: tokens.refreshToken }, generation))) {
      return false;
    }
    // Checked again after the save: a move while it ran must not get these tokens (N1).
    if (generation !== this.generation) return false;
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
      this.localUnlockSecret = kept.localUnlockSecret;
      // The device stays known; only the session goes.
      await this.write({ ...kept, refreshToken: null });
    }
    this.set({
      status: "signed_out",
      reason,
      ownerName: this.ownerName,
      passkeyHere: this.passkeyHere,
      localUnlock: this.localUnlockSecret !== null,
    });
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

  /**
   * Keeps `stored` on disk and in memory, unless the place changed since `generation` (while
   * encrypting or writing, N1): then nothing of it is kept and the answer is false. A file
   * that still lands after a move belongs to the old place and is dropped at the next load.
   */
  private async save(stored: Stored, generation: number = this.generation): Promise<boolean> {
    if (!(await this.write(stored, generation))) return false;
    if (generation !== this.generation) return false;
    this.stored = stored;
    this.credential = stored.credential;
    this.ownerName = stored.ownerName;
    this.credentialPlace = stored.place;
    this.passkeyHere = stored.passkeyHere;
    this.localUnlockSecret = stored.localUnlockSecret;
    return true;
  }

  private async write(stored: Stored, generation: number = this.generation): Promise<boolean> {
    const encrypted = await this.options.protector.encrypt(JSON.stringify(stored));
    if (generation !== this.generation) return false;
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    await writeFile(temporary, encrypted, { mode: 0o600 });
    if (generation !== this.generation) {
      await rm(temporary, { force: true });
      return false;
    }
    await rename(temporary, this.file);
    return true;
  }

  /** One request, parsed with the schema the route documents for its status. */
  private async send(
    route: RouteDefinition,
    input: RouteInput,
    token?: string,
    timeoutMs?: number,
  ): Promise<ApiAnswer> {
    if (this.serverUrl === null) {
      return { status: 503, body: { code: "unavailable", issues: [], retryAfterSeconds: null } };
    }
    const path = route.path.replace(/\{([A-Za-z]+)\}/g, (_match, name: string) => {
      const value = input.params?.[name];
      if (value === undefined) throw new Error(`missing path parameter ${name}`);
      return encodeURIComponent(value);
    });
    if (!(await this.transportAllowed(this.serverUrl))) {
      // Tailscale stopped, or the saved URL no longer passes the rule: nothing is sent (no
      // password, setup code or token on plain http). The page shows the server as offline.
      return { status: 503, body: { code: "unavailable", issues: [], retryAfterSeconds: null } };
    }
    const url = new URL(path, this.serverUrl);
    for (const [key, value] of Object.entries(input.query ?? {})) {
      url.searchParams.set(key, String(value));
    }
    let response: Response;
    try {
      response = await (this.localFetch ?? this.options.fetch ?? fetch)(url, {
        method: route.method,
        headers: {
          accept: "application/json",
          ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
          ...(input.body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs ?? this.options.timeoutMs ?? 15_000),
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

  /**
   * The saved URL passed the A2 check once; the rule is checked again before requests, because
   * Tailscale can stop (or switch to userspace mode) between A2, B1 and a relaunch. https and
   * loopback answer at once; a tailnet URL's verdict is kept for {@link TRANSPORT_RECHECK_MS}.
   */
  async transportAllowed(url: string): Promise<boolean> {
    const now = Date.now();
    const verified = this.transportVerified;
    if (verified?.url === url && now - verified.at < TRANSPORT_RECHECK_MS) return true;
    try {
      await (this.options.transport ?? checkTransport)(url);
    } catch {
      this.transportVerified = null;
      return false;
    }
    this.transportVerified = { url, at: now };
    return true;
  }
}
