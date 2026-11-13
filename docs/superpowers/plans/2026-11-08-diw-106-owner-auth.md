# DIW-106 Owner Auth Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md), task by task in order. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** One owner per Diwan server signs in with a password, passkey or recovery code (optional TOTP). Each device gets its own rotating session, idle lock and revoke. Every API route, including the event stream, requires a session. The loopback-only rule goes away.

**Architecture:** Routes declare `auth` in `@diwan/contracts`. One Fastify `onRequest` hook in `apps/server/src/auth/hook.ts` checks the bearer token, the session state and the idle lock before any handler or WebSocket upgrade runs. Auth state lives in Postgres: owner, devices, sessions, passkeys, recovery codes, WebAuthn challenges and encrypted secrets. Every change that clients need to see is published through `EventLog.append` in the same transaction. Secrets (the TOTP secret now, code-host tokens later) are encrypted with AES-256-GCM, using a key the host provides.

**Tech Stack:** Fastify 5, Drizzle/pg, Zod 4, `@simplewebauthn/server` 14.1.0 (new dependency, named by the task row), and `node:crypto` for argon2id, AES-256-GCM, HMAC-SHA1 (TOTP), SHA-256 and random tokens. There is no otplib, libsodium or argon2 package.

**Spec:**
- Task row: docs/15 › DIW-106.
- Product rules: docs/14 §3, §3a, §3b; docs/17 §4 B1; docs/screens/S12 (B1, B1b, B1c, Sign in); docs/02 FR-48, FR-49, US-13; docs/08 §3 (`auth.new_device`, `auth.failed_attempts`).
- Owner decisions of 2026-11-08 (verbatim in HANDOFF.md):
  1. An owner account plus rotating per-device sessions, recorded in a new ADR that supersedes ADR-0006. QR pairing comes later.
  2. AES-256-GCM from Node crypto for TOTP secrets and code-host tokens. The key comes from a key file on servers and from the macOS Keychain on the Mac.
  3. Node's built-in argon2.
  4. The top 100,000 from HIBP Pwned Passwords (CC BY 4.0, credited), stored hashed.
  5. A one-time setup code for first-owner creation from a non-local client. It is single-use and expires.
  6. The server enforces the idle lock (30/15/5 min). Unlock uses the passkey, not the password.
  7. Device is «جهاز متصل» / «الأجهزة المتصلة»; Machine keeps «الجهاز».

## Global Constraints

- **Names:** entity and field names exactly as in docs/04; event ids exactly as in docs/08 §3 (docs/16 §6).
- **Validation:** every request and response goes through `@diwan/contracts` (`defineRoute`). Responses use public views only, never a `*Record`.
- **Strings:** no hard-coded user-facing strings. Notification titles and bodies come from `packages/i18n`, in EN and AR, written to docs/19.
- **Logging:** never log a password, token, device key, TOTP secret or code, recovery code, setup code or secret key (docs/16 §3). The setup code goes to stderr through a callback, never to pino.
- **Dependencies:** the only new runtime dependency is `@simplewebauthn/server@14.1.0`, added to the pnpm catalog. It must be at least 24 h old (`minimumReleaseAge: 1440`); if it isn't, use the newest 14.x that is. Nothing else, and no `allowBuilds` change.
- **Password:** at least 12 Unicode code points after NFC; at most 1,024. Hashed with argon2id `m=65536, t=3, p=4`, a 16-byte salt and a 32-byte tag, stored as a PHC string `$argon2id$v=19$m=65536,t=3,p=4$<salt b64>$<hash b64>` (unpadded standard base64).
- **Breached list:** SHA-256 of every entry in the NCSC "100k most used passwords" list (derived from HIBP Pwned Passwords) that is at least 12 code points after NFC: 1,212 entries. Source: SecLists `Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt`, sha256 `c2e5696882c603b76bb67a47ee970897e5a76fc4c3f5547abe3d0ca340c576e0`. Credit "Pwned Passwords by Troy Hunt (haveibeenpwned.com), CC BY 4.0".
- **Tokens:** 32 random bytes, base64url, with a prefix: access `dwa_`, refresh `dwr_`, device key `dwd_`. Stored only as SHA-256 hex.
- **Token lifetimes:** access tokens last 15 min. Refresh tokens last 30 days, sliding on each refresh. Device keys never expire; revoking the device ends them. WebAuthn challenges last 5 min and are single use; expired challenges are deleted whenever a new challenge is created. The setup code lasts 60 min, is single use, and is printed again only on restart.
- **Idle lock (minutes per platform):** `macos` 30, `web` 15, `ios` 5, `cli` 30.
- **Failed attempts:** after 5 failed password, TOTP or recovery-code attempts, sign-in locks. Consecutive locks escalate 1 → 5 → 15 → 60 min (the 4th and later locks stay at 60). One Critical `auth.failed_attempts` notification is sent per lock. A successful sign-in resets both the failure counter and the escalation. Passkey sign-in still works during a lock, and passkey failures don't count. (Owner change, 2026-11-08.)
- **Refresh grace:** if the immediately previous refresh token is presented within 60 s of its rotation, with the session's own device credential, the session rotates again. Any other reuse, or a reuse after 60 s, revokes the session. (Owner change, 2026-11-08.)
- **Recovery codes:** 10 codes, Crockford base32, `XXXXX-XXXXX` (50 bits each), stored as HMAC-SHA256 hex under a key derived from the server secret key (HKDF-SHA256, info `diwan:recovery-code`) (changed in final review; was SHA-256 hex). Input is accepted with any case, spaces or hyphens, and `O→0`, `I/L→1`.
- **TOTP:** RFC 6238 (SHA-1, 6 digits, 30 s period, a window of ±1 step), with a 20-byte secret and an unpadded RFC 4648 base32 secret. A step that has been used once is refused. It is required only for a password sign-in on a new device (docs/17 §4). Passkey and recovery-code sign-ins skip it.
- **WebAuthn:** `rpName` "Diwan"; `rpID` from `DIWAN_RP_ID` (default `localhost`); origins from `DIWAN_RP_ORIGINS` (default `DIWAN_ALLOWED_ORIGINS`), each with a host equal to the rpID or under it. `userVerification: "required"`, `residentKey: "required"`, `attestationType: "none"`.
- **Stream close codes:** `4401` session ended (revoked, expired or signed out); `4423` session locked (idle).
- **Migration:** one new migration, `apps/server/drizzle/0002_owner_auth.sql`, generated by `pnpm --filter @diwan/server db:generate` from the Drizzle schema. Allowed because this task adds tables.
- **Docs:** behaviour changes update docs in the same PR (CLAUDE.md §2). A new concept goes in the glossary first (docs/16 §1).

## Review Focus

1. **Refresh retry after a network drop.** A client that lost the refresh response resends the previous token. Within 60 s, from the same device, it gets a fresh pair; later, or from another device, the session is revoked. Tests `refresh grace: the previous token within 60 s from the same device rotates again`, `refresh reuse after 60 s revokes the session and closes its stream` and `refresh reuse with another device's credential revokes`. Document the grace in docs/03 §2.1a.
2. **Unicode passwords.** An Arabic or accented password typed on Mac (NFD) and on iPhone (NFC) must match. Test `a password signs in whether typed as NFC or NFD` (Task 4).
3. **Tailscale serve makes every request look local.** A proxied request (it has `X-Forwarded-For`, `Forwarded` or `Tailscale-User-Login`) is not local and needs the setup code. Test `a proxied first-owner request needs the setup code` (Task 7).
4. **Concurrent failures race the counter.** Five wrong passwords sent at once still lock, and exactly one notification is sent. Test `five concurrent wrong passwords lock once with one notification` (Task 8).
5. **Device name in an Arabic notification.** A Latin device name ("Nasr’s MacBook") inside the Arabic title stays isolated (U+2068 … U+2069). Test `Arabic new-device title isolates the device name` (Task 8).

---

## File structure

**Contracts (`packages/contracts/src`)**
- `entities/owner.ts`: modify Passkey, Owner, OwnerRecord, Device, DeviceRecord, Session and SessionRecord, plus `idleLockMinutes`.
- `entities/notification.ts`: add `deviceId`.
- `events/domain-events.ts`: add `device.updated` and `owner.updated`.
- `api/route.ts`: `auth` on `RouteDefinition`; `defineRoute` rules.
- `api/errors.ts`: new codes; `retryAfterSeconds`.
- `api/webauthn.ts` (new): WebAuthn JSON shapes.
- `api/auth.ts` (new): sign-in, refresh, sign-out, unlock, passkeys, TOTP and recovery codes.
- `api/owner.ts` (new): `getAuthStatus`, `createOwner`, `getOwner`.
- `api/devices.ts` (new): `listDevices`, `revokeDevice`, `confirmDevice`.
- `api/events.ts`: `StreamCloseCode`.
- `api/index.ts`: `apiRoutes`.
- `openapi/document.ts`: `securitySchemes` and per-operation `security`.
- `messages.ts`: new `ValidationMessage` keys.

**Server (`apps/server/src`)**
- `auth/password.ts`: argon2id PHC, NFC, policy.
- `auth/breached.ts`: loads `data/breached-passwords.sha256.txt`.
- `auth/tokens.ts`: token generation and hashing.
- `auth/totp.ts`: RFC 6238 and base32.
- `auth/recovery-codes.ts`: generate, normalise, hash.
- `auth/secrets.ts`: `SecretStore` (AES-256-GCM).
- `auth/store.ts`: `AuthStore`, all auth SQL.
- `auth/sessions.ts`: `SessionService`: issue, authenticate, rotate, revoke, idle.
- `auth/hook.ts`: `registerAuth`: the route-level check and `request.auth`.
- `auth/streams.ts`: `StreamRegistry`.
- `auth/notify.ts`: auth notifications rendered from i18n.
- `auth/setup-code.ts`: `SetupCode`.
- `auth/webauthn.ts`: wrapper around `@simplewebauthn/server`.
- `auth/sign-in.ts`: `SignInService`: the shared device and lock flow.
- `routes/owner.ts`, `routes/auth.ts`, `routes/devices.ts`.
- Modify: `config.ts`, `server.ts`, `app.ts`, `main.ts`, `http/route.ts`, `http/errors.ts`, `routes/events.ts`, `db/schema.ts`, `logger.ts`, `index.ts`.
- `apps/server/data/breached-passwords.sha256.txt`, plus `apps/server/scripts/build-breached-list.mjs`.

**Server tests (`apps/server/test`)**
- `auth.ts`: `signUpOwner`, `signIn`, `authHeaders`.
- `webauthn.ts`: `SoftwareAuthenticator`.
- `clock.ts`: `TestClock`.
- Modify: `server.ts` (secret key, clock, stream headers).

**i18n:** `packages/i18n/src/locales/{en,ar}.json`, `packages/i18n/src/contracts.test.ts`.

**Docs:**
- New: `docs/adr/0014-owner-account-and-device-sessions.md`.
- Edit: `docs/adr/0006` (status line only), `docs/03` §2.1 and §2.1a, `docs/04`, `docs/08`, `docs/13` (§1 auth row and libraries), `docs/14` §1, §3, §3a and §3b, `docs/glossary.md`, `docs/15` (DIW-106 note), `.env.example`, `README.md`.

---

### Task 1: ADR-0014 and glossary terms

**Files:**
- Create: `docs/adr/0014-owner-account-and-device-sessions.md`
- Modify: `docs/adr/0006-single-user-tailscale.md` (status line), `docs/adr/README.md` (index), `docs/glossary.md`

**Interfaces:** Produces the glossary terms and code identifiers that Task 3 uses as i18n keys: `device`, `session`, `passkey`, `recoveryCode`, `twoStepCode`, `idleLock`, `setupCode`.

- [ ] **Step 1: Write ADR-0014.** Status: Accepted · 2026-11-08, supersedes ADR-0006. Record decisions 1–6 from the Spec and their consequences:
  - The single-user, self-hosted, Tailscale-only parts of 0006 stay.
  - "Device pairing tokens instead of accounts" is replaced by an owner account plus per-device sessions.
  - QR pairing is deferred to the iOS pairing work (DIW-303). It will mint a session for a new device through the same `SignInService`.
- [ ] **Step 2: Mark ADR-0006.** Set its status to "Superseded by ADR-0014 · 2026-11-08". This is the only edit to an accepted ADR that docs/16 §1 allows. Add 0014 to the ADR index.
- [ ] **Step 3: Add glossary rows (EN · AR · identifier · meaning).** Check the Arabic for Passkey, Recovery code and two-step code against the Figma S12 frames before writing it: Desktop App `hSP2B27tqrvRslqODuVMeU`, nodes `50:10848`, `50:16645` and `54:22689` (`get_screenshot`). Where Figma differs, Figma wins.

  | EN | AR | Identifier | Meaning |
  |---|---|---|---|
  | Device | جهاز متصل (pl. الأجهزة المتصلة) | `device` | A phone, Mac or browser the owner signs in on; can be revoked. Not a Machine |
  | Session | جلسة | `session` | One signed-in period on one device |
  | Passkey | مفتاح المرور | `passkey` | Touch ID / Face ID credential |
  | Recovery code | رمز الاسترداد | `recoveryCode` | One of 10 single-use codes |
  | Two-step code | رمز التحقق بخطوتين | `twoStepCode` | 6-digit TOTP code from an authenticator app |
  | Idle lock | القفل عند الخمول | `idleLock` | Session locks after minutes without use |
  | Setup code | رمز الإعداد | `setupCode` | One-time code a new server prints for first-owner creation |

- [ ] **Step 4: Commit.** `docs(DIW-106): ADR-0014 owner account and device sessions; auth glossary terms`

### Task 2: Contracts — entities, events, errors, route auth

**Files:**
- Modify: `packages/contracts/src/entities/owner.ts`, `entities/notification.ts`, `events/domain-events.ts`, `api/route.ts`, `api/errors.ts`, `api/events.ts`, `messages.ts`, `openapi/document.ts`
- Modify tests: `entities.test.ts`, `api.test.ts`, `openapi.test.ts`, `fixtures.test-helper.ts`

**Interfaces (produces):**
- `Passkey` public: `{ id, name: string(1..64), publicKey, counter, transports, deviceId, deviceType: "singleDevice"|"multiDevice", backedUp: boolean, createdAt, lastUsedAt: Timestamp|null }`.
- `Owner` public: `ownerFields` plus `createdAt`, and `twoStepEnabled: boolean`. It exposes no other TOTP state; the name must avoid the secret-name regex.
- `OwnerRecord`: as now, plus `createdAt`, `failedAttempts: int≥0`, `lockCount: int≥0` (consecutive locks since the last success), `lockedUntil: Timestamp|null`, and `totp.lastUsedStep: int|null`.
- `Device` public: plus `createdAt`, `confirmedAt: Timestamp|null`.
- `DeviceRecord`: `Device` plus `keyHash: string` (never published).
- `Session` public: `{ id, deviceId, createdAt, lastActiveAt, expiresAt, idleLockMinutes }`.
- `SessionRecord`: plus `accessTokenHash`, `accessExpiresAt`, `refreshTokenHash`, `previousRefreshTokenHash: string|null`, `refreshedAt: Timestamp` (when the current refresh token was issued), `revokedAt: Timestamp|null`.
- `idleLockMinutes: Readonly<Record<Platform, number>>`, with the values from Global Constraints.
- `Notification.deviceId: Id|null` (default null).
- `DomainEvent` variants `device.updated` (payload `Device`) and `owner.updated` (payload `Owner`).
- `ApiErrorCode` gains `unauthorized`, `session_locked`, `owner_exists`, `too_many_attempts`, `totp_required`, `setup_code_required`, `no_passkey`. `ApiError.retryAfterSeconds: int>0|null` (default null).
- `RouteDefinition.auth: "public" | "session" | "owner"` (required):
  - `session` accepts an idle-locked session;
  - `owner` needs an unlocked one.

  `defineRoute` throws unless every non-public route documents a 401 with `ApiError`.
- `StreamCloseCode = { sessionEnded: 4401, sessionLocked: 4423 } as const`.
- `ValidationMessage` gains `passwordTooShort`, `passwordBreached`, `passwordTooLong`, `twoStepCode`, `recoveryCode`, `setupCode`, `deviceKey`, `accessToken`, `refreshToken`.
- OpenAPI: `components.securitySchemes.bearer = { type: "http", scheme: "bearer" }`; every non-public operation gets `security: [{ bearer: [] }]`.

- [ ] **Step 1: Write the failing tests.**
  - `api.test.ts`:
    - "a non-public route must document 401": `defineRoute({ ...valid, auth: "owner", responses: { 200: ok } })` throws `/401/`.
    - "every route declares auth": `apiRoutes.every(r => ["public","session","owner"].includes(r.auth))`.
  - `openapi.test.ts`:
    - "owner routes carry bearer security": `paths["/v1/events"].get.security` equals `[{ bearer: [] }]` and `paths["/v1/health"].get.security` is undefined.
    - "publishes no secret material": now passes an allow-list, `CREDENTIAL_CARRIERS = ["CreateOwnerRequest","CreateOwnerResult","PasswordSignInRequest","RecoveryCodeSignInRequest","RefreshSessionRequest","TokenPair","SignInResult","RecoveryCodeSet","TotpEnrolment"]`. Each listed component is skipped; every other component is still checked with the same regex. A second test, "no entity references a credential carrier", walks every component that is not in the list and asserts that no `$ref` points to one.
  - `entities.test.ts`: `SessionRecord`, `DeviceRecord` and `OwnerRecord` fixtures parse; the public `Session` and `Device` strip the hashes; `idleLockMinutes.ios === 5`.
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/contracts test`. Expected: FAIL (`auth` is missing; the new fields are undefined).
- [ ] **Step 3: Implement the interfaces above.**
  - Give `getHealth` `auth: "public"` and `listEvents` `auth: "owner"`, with a 401 `ApiError` response.
  - Pass `CREDENTIAL_CARRIERS` into the secret-material test.
  - Regenerate `openapi/openapi.json` with `pnpm --filter @diwan/contracts openapi`.
  - Update `swift/Tests/DiwanAPITests/DecodingTests.swift` sample JSON for the changed `Device`, `Session` and `Notification` (`deviceId`).
  - Run `pnpm --filter @diwan/contracts swift` (expected: "DiwanAPI is up to date").
- [ ] **Step 4: Run them and confirm they pass.** Run `pnpm --filter @diwan/contracts test`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(contracts): auth fields, device/owner events, route auth and bearer security (DIW-106)`

### Task 3: Contracts — auth API routes, and i18n text

**Files:**
- Create: `packages/contracts/src/api/webauthn.ts`, `api/auth.ts`, `api/owner.ts`, `api/devices.ts`
- Modify: `api/index.ts`, `openapi/openapi.json`, `swift/Tests/...`
- Modify: `packages/i18n/src/locales/{en,ar}.json`, `packages/i18n/src/contracts.test.ts`

**Interfaces (produces).** Every schema is published with `publish(…, "<Name>")`.
- **WebAuthn JSON:** `PublicKeyCredentialCreationOptionsJSON`, `PublicKeyCredentialRequestOptionsJSON`, `RegistrationResponseJSON` and `AuthenticationResponseJSON`. Each is a `z.looseObject` with the WebAuthn L3 required members: challenge, rp, user, `pubKeyCredParams`, id, `rawId`, response, type and `clientExtensionResults`. Binary members are `Base64Url`.
- **Shared shapes:**
  - `DeviceInfo { name: string(1..80), platform: Platform, locale: Locale }`
  - `DeviceCredential { deviceId: Id, deviceKey: /^dwd_[A-Za-z0-9_-]{43}$/ }`
  - `SignInDevice { device: DeviceInfo, credential: DeviceCredential|null }` (the `device` and `credential` fields are spread into each sign-in body)
  - `TokenPair { accessToken /^dwa_/, accessExpiresAt, refreshToken /^dwr_/, refreshExpiresAt }`
  - `SignInResult { owner: Owner, device: Device, session: Session, tokens: TokenPair, deviceKey: string|null, recoveryCodesLeft: int }`
  - `RecoveryCodeSet { codes: string[10] }`
  - `CreateOwnerResult = SignInResult` plus `recoveryCodes: RecoveryCodeSet`
  - `AuthStatus { ownerExists: boolean, setupCodeRequired: boolean }`
  - `TotpEnrolment { otpauthUri: string, secret: string }`
  - `TotpCodeRequest { code: /^\d{6}$/ }`
  - `PasskeySignInOptions { challengeId: Id, options: PublicKeyCredentialRequestOptionsJSON }` and `PasskeyRegistrationOptions { challengeId: Id, options: PublicKeyCredentialCreationOptionsJSON }`
  - `DeviceList { devices: Device[] }`
- **Routes** (`operationId` · method · path · auth · success schema):

  | operationId | Method | Path | Auth | Success |
  |---|---|---|---|---|
  | `getAuthStatus` | GET | `/v1/auth/status` | public | 200 AuthStatus |
  | `createOwner` | POST | `/v1/owner` | public | 201 CreateOwnerResult (body `CreateOwnerRequest { fullName, preferredName, email, password, timezone, ...SignInDevice, setupCode: string\|null }`; errors 400/403 `setup_code_required`/409 `owner_exists`) |
  | `getOwner` | GET | `/v1/owner` | owner | 200 Owner |
  | `signInWithPassword` | POST | `/v1/auth/sign-in/password` | public | 200 SignInResult (`{ password, twoStepCode: string\|null, ...SignInDevice }`; 401 `unauthorized`/`totp_required`, 429 `too_many_attempts`) |
  | `signInWithRecoveryCode` | POST | `/v1/auth/sign-in/recovery-code` | public | 200 SignInResult (`{ recoveryCode, ...SignInDevice }`) |
  | `getPasskeySignInOptions` | POST | `/v1/auth/sign-in/passkey/options` | public | 200 PasskeySignInOptions |
  | `signInWithPasskey` | POST | `/v1/auth/sign-in/passkey` | public | 200 SignInResult (`{ challengeId, response: AuthenticationResponseJSON, ...SignInDevice }`) |
  | `refreshSession` | POST | `/v1/auth/refresh` | public | 200 TokenPair (`RefreshSessionRequest { refreshToken, credential: DeviceCredential }`) |
  | `signOut` | POST | `/v1/auth/sign-out` | session | 200 Session |
  | `getUnlockOptions` | POST | `/v1/auth/unlock/options` | session | 200 PasskeySignInOptions (409 `no_passkey`) |
  | `unlockSession` | POST | `/v1/auth/unlock` | session | 200 Session (`{ challengeId, response }`) |
  | `getPasskeyRegistrationOptions` | POST | `/v1/auth/passkeys/options` | owner | 200 PasskeyRegistrationOptions |
  | `addPasskey` | POST | `/v1/auth/passkeys` | owner | 201 Passkey (`{ challengeId, name, response: RegistrationResponseJSON }`) |
  | `startTotpEnrolment` | POST | `/v1/auth/totp` | owner | 200 TotpEnrolment |
  | `confirmTotp` | POST | `/v1/auth/totp/confirm` | owner | 200 Owner (TotpCodeRequest) |
  | `disableTotp` | POST | `/v1/auth/totp/disable` | owner | 200 Owner (TotpCodeRequest) |
  | `regenerateRecoveryCodes` | POST | `/v1/auth/recovery-codes` | owner | 200 RecoveryCodeSet |
  | `listDevices` | GET | `/v1/devices` | owner | 200 DeviceList |
  | `revokeDevice` | POST | `/v1/devices/{deviceId}/revoke` | owner | 200 Device |
  | `confirmDevice` | POST | `/v1/devices/{deviceId}/confirm` | owner | 200 Device |

  - Every route documents 400, 500, and 503 where it touches the database. Non-public routes also document 401.
  - `apiRoutes` lists them in the table order, after `getHealth` and `listEvents`.
- **i18n keys (EN and AR, docs/19):**
  - `glossary.{device,session,passkey,recoveryCode,twoStepCode,idleLock,setupCode}`
  - `error.<each new code>`
  - `validation.<each new ValidationMessage>`
  - `notification.auth.new_device.title` = "New sign-in on {device}" / «تسجيل دخول جديد من ⁨{device}⁩»
  - `notification.auth.new_device.body` = "If this wasn’t you, revoke it now." / «إن لم تكن أنت، فألغِ وصوله الآن.»
  - `notification.auth.failed_attempts.title` = ICU plural on `{count}` ("{count} failed sign-in attempts", with all six Arabic forms)
  - `notification.auth.failed_attempts.body` = ICU plural on `{minutes}`: "Sign-in is locked for {minutes, plural, one {# minute} other {# minutes}}.", with all six Arabic forms of «دقيقة» (e.g. «تسجيل الدخول مقفل لمدة دقيقة واحدة» / «… # دقائق» / «… # دقيقة»). `notify.failedAttempts(count, minutes)` passes both.
  - `notificationAction.{itWasMe,revoke,openDevices}` (follow the docs/19 §4 button rule)

- [ ] **Step 1: Write the failing tests.**
  - `api.test.ts` › "auth routes": `apiRoutes.map(r => r.operationId)` equals the table order; `createOwner.auth === "public"`; `revokeDevice.params` has `deviceId`.
  - `i18n contracts.test.ts`:
    - "notification text for every auth event": `expectText` on the four `notification.auth.*` keys and the three `notificationAction.*` keys;
    - "the Arabic new-device title isolates {device}": the AR value contains `⁨{device}⁩`.
  - Glossary sync: the existing test now needs the new terms.
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/contracts --filter @diwan/i18n test`. Expected: FAIL.
- [ ] **Step 3: Implement the routes and schemas,** then add the catalog strings.
  - Regenerate `openapi.json` and run `pnpm --filter @diwan/contracts swift`. Expected: it builds. swift-openapi-generator must accept the loose WebAuthn objects; if it rejects them, give them `additionalProperties: true` through `.catchall(z.unknown())`.
  - Check every string against the docs/19 §6 checklist.
- [ ] **Step 4: Run them and confirm they pass.** Run `pnpm --filter @diwan/contracts --filter @diwan/i18n test && pnpm --filter @diwan/contracts swift`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(contracts): owner, auth and device routes; auth text in EN and AR (DIW-106)`

### Task 4: Server crypto primitives and the breached-password list

**Files:**
- Create: `apps/server/src/auth/{password,breached,tokens,totp,recovery-codes}.ts` and `.test.ts` beside each
- Create: `apps/server/scripts/build-breached-list.mjs`, `apps/server/data/breached-passwords.sha256.txt`
- Modify: `apps/server/package.json` (`files` gains `data`)

**Interfaces (produces):**
- `hashPassword(password: string): Promise<string>` and `verifyPassword(password: string, phc: string): Promise<boolean>`. Both NFC-normalise first and use `crypto.argon2` (async) with the Global Constraints parameters. Verify parses the PHC string, recomputes, and compares with `timingSafeEqual`.
- `checkPassword(password: string): "ok" | "too_short" | "too_long" | "breached"`.
- `isBreached(password: string): boolean` takes the SHA-256 hex of the NFC password and looks it up in a `Set` loaded once from the data file. Lines starting with `#` are comments.
- `newToken(kind: "access" | "refresh" | "device"): string` and `hashToken(token: string): string` (SHA-256 hex).
- `base32Encode(bytes: Buffer): string`, `newTotpSecret(): Buffer` (20 bytes), and `totpCode(secret: Buffer, step: number): string`.
- `verifyTotp(secret: Buffer, code: string, now: Date, lastUsedStep: number | null): number | null`. It returns the matched step, and null when the code doesn't match or its step is ≤ `lastUsedStep`.
- `otpauthUri(secretBase32: string, email: string): string` → `otpauth://totp/Diwan:<email>?secret=<b32>&issuer=Diwan&algorithm=SHA1&digits=6&period=30`, with the label URI-encoded.
- `newRecoveryCodes(): string[]` (10 codes), `normaliseRecoveryCode(input: string): string | null` (returns `XXXXX-XXXXX` or null), and `hashRecoveryCode(normalised: string, key: Buffer): string` (HMAC-SHA256 hex; `deriveRecoveryCodeKey(secretKey)` gives the key; changed in final review).

- [ ] **Step 1: Write the failing tests.**
  - `password.test.ts`:
    - "hash is a PHC argon2id string": matches `/^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/`;
    - "verify accepts the password and refuses another";
    - "a password signs in whether typed as NFC or NFD": hash `"كلمةسرّطويلةé1"` in NFD, verify the NFC form → true;
    - `checkPassword`: "11 code points is too_short (Arabic counted by code point)" (`"أبجدهوزحطيك"`), "q1w2e3r4t5y6 is breached", 1,025 chars is `too_long`, a random 16-char string is `ok`.
  - `breached.test.ts`: "the data file has 1,212 unique sorted SHA-256 lines and the credit header" (it contains `CC BY 4.0`).
  - `totp.test.ts`:
    - "RFC 6238 SHA-1 vectors": secret `Buffer.from("12345678901234567890")`, steps for T = 59, 1111111109, 1111111111, 1234567890, 2000000000 → the last 6 digits of `94287082`, `07081804`, `14050471`, `89005924`, `69279037`;
    - "accepts ±1 step and refuses ±2";
    - "refuses a step already used";
    - "base32 RFC 4648 vectors": `"foobar"` → `MZXW6YTBOI`.
  - `recovery-codes.test.ts`:
    - "10 distinct codes in XXXXX-XXXXX Crockford";
    - "normalises `abcde fghjk`, `ABCDE-FGHJK` and `abcdefghjk` to the same code";
    - "maps O→0 and I/L→1";
    - "refuses U and wrong length".
  - `tokens.test.ts`: the prefixes, a length of 47, and a hash of 64 hex characters.
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server exec vitest run src/auth`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The script `build-breached-list.mjs <list.txt>` checks the source sha256 from Global Constraints, keeps the NFC entries of 12 or more code points, writes the sorted unique uppercase SHA-256 hex lines, and puts header comments first: source, sha256, credit, how to rebuild.
  - Run it once on the downloaded list. Keep the list in the scratchpad; never commit the plaintext.
- [ ] **Step 4: Run them and confirm they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): password, TOTP, token and recovery-code primitives; breached-password list (DIW-106)`

### Task 5: Config, secrets, schema, migration; lift loopback-only

**Files:**
- Modify: `apps/server/src/config.ts`, `server.ts`, `main.ts`, `db/schema.ts`, `logger.ts`, and the tests `config.test.ts`, `server.test.ts`
- Create: `apps/server/src/auth/secrets.ts` (+ test), `apps/server/drizzle/0002_owner_auth.sql` (generated), `apps/server/test/clock.ts`
- Modify: `apps/server/test/server.ts`, `.env.example`

**Interfaces:**
- **Consumes:** contracts from Task 2.
- **Produces:**
  - `ServerConfig` gains `secretKeyFile: string`, `rpId: string` and `rpOrigins: string[]`.
    - Env `DIWAN_SECRET_KEY_FILE` is required: a file holding base64 of exactly 32 bytes (`openssl rand -base64 32`).
    - `DIWAN_RP_ID` defaults to `localhost`. `DIWAN_RP_ORIGINS` is comma-separated and defaults to the allowed origins; an origin whose host is not the rpID or under it is a `ConfigError(["DIWAN_RP_ORIGINS"])`.
    - `loadSecretKey(path): Buffer` throws `ConfigError(["DIWAN_SECRET_KEY_FILE"])` on a wrong length and never includes the content.
  - `ServerOptions` gains these:
    - `secretKey: Buffer` (required; DIW-107 reads it from the macOS Keychain);
    - `webauthn?: { rpId: string; origins: readonly string[] }`;
    - `now?: () => Date` (tests);
    - `onSetupCode?: (code: string, expiresAt: Date) => void`.
  - `requireLoopbackHost`, `LoopbackOnlyError` and `REMOTE_ACCESS_NEEDS_AUTH` are removed.
  - `SecretStore`:
    - `constructor(db: Database, key: Buffer)`
    - `put(purpose: "totp" | "totp_pending" | "code_host", plaintext: Buffer, tx?: Executor): Promise<string>` (returns the secret id, a uuid)
    - `get(id: string): Promise<Buffer>`
    - `delete(id: string, tx?: Executor): Promise<void>`
    - `keyId` (the first 16 hex characters of SHA-256(key))
    - Each value uses a 12-byte random nonce, with the 16-byte tag appended to the ciphertext, and the AAD `diwan:<purpose>:<id>`.
  - Drizzle tables:
    - `owner`: singleton `id smallint pk check (id = 1)`, plus `owner_id uuid unique` and the profile columns.
    - `devices`, `sessions`, `passkeys`, `recovery_codes`, `webauthn_challenges` and `secrets`, with column names in snake_case of the Task 2 record fields.
    - `sessions.access_token_hash` and `refresh_token_hash` are unique; `previous_refresh_token_hash` is indexed. `devices.key_hash` is unique.
  - `TestClock { now(): Date; advance(ms: number): void }`.
  - `startTestServer({ clock?, host? })` passes a random 32-byte `secretKey` and `now: clock.now`.
- Logger: `redact.paths` add `"*.accessToken"`, `"*.refreshToken"`, `"*.deviceKey"`, `"*.recoveryCode"`, `"*.twoStepCode"`, `"*.setupCode"` and `"secretKey"`. Strip query strings from logged request URLs with a `req` serializer.

- [ ] **Step 1: Write the failing tests.**
  - `config.test.ts`:
    - "accepts 0.0.0.0, :: and a tailnet name as DIWAN_HOST" (replaces the loopback tests);
    - "requires DIWAN_SECRET_KEY_FILE";
    - "refuses a key file that is not 32 bytes, naming the variable only";
    - "refuses an RP origin outside the rpID".
  - `server.test.ts`: "starts on 0.0.0.0" (listen, `GET /v1/health` → 200, close).
  - `secrets.test.ts`:
    - "round-trips";
    - "stored ciphertext contains neither the plaintext nor its base32";
    - "another key cannot read it" (GCM auth failure throws);
    - "two puts of the same value differ" (nonce).
  - `migrate.test.ts`: the existing "match the Drizzle schema" test covers the generated migration.
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Run `pnpm --filter @diwan/server db:generate --name owner_auth`. Check that the journal entry for `0002` has `when` greater than `0001`'s.
  - `main.ts` reads the key file and passes `secretKey`. It also passes `onSetupCode`, which writes `diwan-server: setup code <code> (valid until <ISO>)` to stderr.
  - `.env.example` drops the loopback note and adds the three new variables.
- [ ] **Step 4: Run them and confirm they pass.** Run `pnpm --filter @diwan/server test`. Expected: PASS, and the existing event and contract tests are still green.
- [ ] **Step 5: Commit.** `feat(server): secret store, auth tables and config; lift the loopback-only rule (DIW-106)`

### Task 6: Sessions, the auth hook and stream protection

**Files:**
- Create: `apps/server/src/auth/{store,sessions,hook,streams}.ts` (+ `sessions.test.ts`, `hook.test.ts`), `apps/server/test/auth.ts`
- Modify: `apps/server/src/http/route.ts`, `http/errors.ts`, `app.ts`, `routes/events.ts`, `routes/events.test.ts`, `http/contract.test.ts`, `test/server.ts` (StreamClient `headers` and `protocols` options)

**Interfaces:**
- **Consumes:** Task 2 contracts, Task 4 `newToken`/`hashToken`, Task 5 tables.
- **Produces:**
  - `AuthStore` (all SQL). Methods: `ownerExists()`, `getOwnerRecord(tx?)`, `toOwner(record)`, `insertDevice`, `findDeviceByKey(deviceId, keyHash)`, `listDevices()`, `updateDevice`, `insertSession`, `findSessionByAccessHash`, `findSessionByRefreshHash`, `findSessionByPreviousRefreshHash`, `updateSession`, `revokeSessions(where: { deviceId } | { sessionId }, at, tx)`, and challenge/passkey/recovery-code methods named in Tasks 8–10.
  - `SessionService`:
    - `issue(deviceId: string, platform: Platform, tx: Executor): Promise<{ session: SessionRecord; tokens: TokenPair }>` (revokes the device's earlier sessions);
    - `authenticate(accessToken: string): Promise<{ session: SessionRecord; locked: boolean } | null>`;
    - `touch(sessionId)` updates `lastActiveAt` when it is older than 30 s;
    - `refresh(refreshToken: string, credential: DeviceCredential): Promise<TokenPair | "reused" | null>`. The current token rotates. The previous token rotates again only when `now - refreshedAt ≤ 60 s` and the credential is the session's device; otherwise it is `"reused"` and the session is revoked. A credential that doesn't match the session's device is `null` (401);
    - `revoke(sessionId)` / `revokeDevice(deviceId)`. Each also calls `StreamRegistry.close(…, 4401)`.
  - `request.auth: { session: SessionRecord; deviceId: string } | undefined` (a Fastify decoration).
  - `registerAuth(app, { sessions, streams })` adds one `onRequest` hook. It reads `request.routeOptions.config.auth` (default `"owner"` for any unregistered route) and `config.activity` (default true).
    - Bearer comes from `Authorization: Bearer dwa_…` or, on WebSocket upgrades only, the subprotocol `diwan.bearer.dwa_…`. The server answers the protocol `diwan`.
    - No token or an unknown, expired or revoked one → 401 `unauthorized`. Idle-locked on an `owner` route → 401 `session_locked`.
  - `registerRoute(app, route, handler, options?: { activity?: boolean })` passes `config: { auth: route.auth, activity }`. `RouteRequest` gains `auth`, `headers`, and `local: boolean`. `local` is true when the remote address is loopback and none of `x-forwarded-for`, `forwarded`, `x-real-ip` or `tailscale-user-login` are present.
  - `StreamRegistry`: `add(sessionId, socket)`, `remove`, `close(where: { sessionId } | { deviceId }, code: number)`.
  - The stream rechecks its session each ping (30 s) and closes with 4401 or 4423.
  - `listEvents` and the stream are registered with `activity: false`.
  - Test helpers: `authHeaders(token)`, and `signUpOwner(server, overrides?) → CreateOwnerResult`, which inserts the owner through `AuthStore` until Task 7 adds the route; Task 7 switches it to `POST /v1/owner`.

- [ ] **Step 1: Write the failing tests.**
  - `hook.test.ts`:
    - "every non-public route answers 401 without a token" (iterate `apiRoutes`, filling path params with a uuid; expect 401 `unauthorized`);
    - "the event stream refuses an upgrade without a token" (StreamClient → close before open, HTTP 401);
    - "a bearer subprotocol opens the stream";
    - "health stays open";
    - "an expired access token is 401" (clock +16 min);
    - "after 30 idle minutes on macos, owner routes answer session_locked and session routes still work";
    - "listEvents does not count as activity" (poll every 5 min for 31 min → locked).
  - `sessions.test.ts`:
    - "refresh rotates both tokens";
    - "refresh grace: the previous token within 60 s from the same device rotates again" (clock +30 s; a new pair; the pair returned first can no longer refresh);
    - "refresh reuse after 60 s revokes the session and closes its stream" (clock +61 s; code 4401);
    - "refresh reuse with another device's credential revokes";
    - "refresh with the current token but another device's credential is 401";
    - "a refresh token expires after 30 days without use";
    - "a new session revokes the device's previous one".
  - `events.test.ts`: existing tests sign up first and pass headers. Add "an open stream closes with 4423 once the session idles past its lock" (clock +31 min, advance the ping).
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Make the ping interval injectable (`EventRouteOptions.pingIntervalMs`) so tests run fast.
- [ ] **Step 4: Run them and confirm they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): device sessions, auth hook on every route and the event stream (DIW-106)`

### Task 7: First run — status, setup code, create owner, get owner

**Files:**
- Create: `apps/server/src/auth/setup-code.ts`, `auth/sign-in.ts` (device part), `auth/notify.ts`, `routes/owner.ts`, `routes/owner.test.ts`
- Modify: `app.ts`, `server.ts`, `test/auth.ts`

**Interfaces:**
- **Consumes:** Tasks 4–6.
- **Produces:**
  - `SetupCode` creates one code at `startServer` when no owner exists, using Crockford `XXXX-XXXX-XXXX`. Methods: `consume(input: string, now: Date): boolean` (single use; false after 60 min) and `active(now): boolean`. It calls `onSetupCode` once.
  - `SignInService.completeSignIn(input: { device: DeviceInfo; credential: DeviceCredential | null; ownerCreated?: boolean }, tx): Promise<{ device: DeviceRecord; isNew: boolean; deviceKey: string | null; session; tokens }>`:
    - a valid credential means a known device: update name, locale and `lastSeenAt`;
    - otherwise insert a new device with a new `dwd_` key;
    - a new device after the owner exists appends `device.updated`, plus `notification.created` from `notify.newDevice(device)`.
  - `notify.newDevice(device: DeviceRecord): Notification` (actions `device.confirm` / `device.revoke`, `threadKey` `device:<id>`) and `notify.failedAttempts(count: number, minutes: number): Notification` (action `devices.open`, `threadKey` `auth`) render EN and AR with `createI18n`.
- Behaviour:
  - `createOwner` checks the password policy (400 with issue `validation.passwordTooShort`, `passwordTooLong` or `passwordBreached` on `["body","password"]`).
  - A non-local request with no owner needs a valid setup code (else 403 `setup_code_required`).
  - It inserts the owner (`workingHours` default Sun–Thu 09:00–18:00, `updatePreference` `balanced`) and 10 recovery codes. A second insert is refused by the singleton constraint → 409 `owner_exists`, checked before the setup code.
  - It returns `CreateOwnerResult` with status 201. No notification is sent for the first device.

- [ ] **Step 1: Write the failing tests** (in `routes/owner.test.ts`).
  - "status before and after owner creation": `{ ownerExists: false, setupCodeRequired: false }` from loopback, then `{ true, false }`.
  - "no sign-up after the owner exists": a second `createOwner` → 409 `owner_exists` (the AC test).
  - "two concurrent creates: one 201, one 409".
  - "weak and breached passwords are refused with i18n keys".
  - "a proxied first-owner request needs the setup code" (header `X-Forwarded-For: 100.64.0.9` → 403; with the code printed through `onSetupCode` → 201; the same code again on a fresh database → 403).
  - "the setup code expires after 60 minutes".
  - "getOwner returns the public owner without hashes" (the response has no `passwordHash` or `recoveryCodes`).
  - "creating the owner emits no new-device notification".
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server exec vitest run src/routes/owner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement,** and switch `signUpOwner` in `test/auth.ts` to the real route.
- [ ] **Step 4: Run them and confirm they pass.** Then run the full server suite. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): first-run owner creation with setup code (DIW-106)`

### Task 8: Password and recovery-code sign-in, failed-attempt lock, refresh, sign-out

**Files:**
- Create: `apps/server/src/routes/auth.ts` (these operations), `routes/auth.test.ts`
- Modify: `auth/sign-in.ts`, `auth/store.ts`

**Interfaces:**
- **Consumes:** Task 7 `SignInService.completeSignIn` and `notify`.
- **Produces:**
  - `SignInService.withAttemptLimit<T>(attempt: (tx) => Promise<T | "failed">): Promise<T | { locked: Date }>`:
    - checks `lockedUntil` first (no argon2 while locked);
    - on `"failed"` it runs `UPDATE owner SET failed_attempts = failed_attempts + 1 … RETURNING`. At 5 it sets `locked_until = now + LOCK_STEPS[min(lock_count, 3)]` with `LOCK_STEPS = [1, 5, 15, 60]` minutes, increments `lock_count`, resets `failed_attempts` to 0, and appends one `auth.failed_attempts` notification in the same transaction;
    - on success it resets `failed_attempts` and `lock_count` to 0.
  - Routes: `signInWithPassword`, `signInWithRecoveryCode`, `refreshSession`, `signOut`.
- Rules:
  - TOTP is required only when the owner has TOTP and the device is not known (401 `totp_required` does not count as a failure; a wrong TOTP does).
  - A recovery code is marked used atomically (`… WHERE used_at IS NULL RETURNING`).
  - 429 carries `retryAfterSeconds` and a `Retry-After` header. `RouteResult` gains an optional `headers`.

- [ ] **Step 1: Write the failing tests** (in `routes/auth.test.ts`).
  - "a known device signs in with the password; no notification".
  - "a new device signing in emits a Critical auth.new_device notification" (AC): the event log has `notification.created` with `event: "auth.new_device"`, `severity: "critical"`, `deviceId` = the new device, actions `device.confirm`/`device.revoke`, and `device.updated`.
  - "Arabic new-device title isolates the device name" (device `"Nasr’s MacBook"`; `title.ar` contains `⁨Nasr’s MacBook⁩`).
  - "five wrong passwords lock for a minute": the 5th → 429 with `retryAfterSeconds` 60; the right password at +30 s → 429; at +61 s → 200.
  - "five concurrent wrong passwords lock once with one notification".
  - "consecutive locks escalate 1, 5, 15, then 60 minutes": four rounds of 5 wrong passwords, each after the previous lock ends; `retryAfterSeconds` 60, 300, 900, 3600, and a fifth round stays at 3600. Exactly one notification per lock.
  - "a successful sign-in resets the escalation" (lock twice, sign in, then the next lock is 1 min again).
  - "TOTP is asked for on a new device only": a new device without a code → 401 `totp_required`; with a code → 200; a known device without a code → 200.
  - "a recovery code works once, ignores case and hyphens, and reports codes left" (9).
  - "a wrong recovery code counts toward the lock".
  - "a revoked device's credential signs in as a new device".
  - "sign-out revokes the session and closes its stream with 4401".
  - "a password sign-in on a revoked owner session is unauthorized".
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server exec vitest run src/routes/auth.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and confirm they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): password and recovery-code sign-in with failed-attempt lock (DIW-106)`

### Task 8b (gate before Task 9): Passkey feasibility and RP ID approach

Controller-run research, not a code task (owner change, 2026-11-08).

- [ ] **Step 1: Desktop.** Find out whether the latest stable Electron (no version is pinned; owner rule: latest) supports WebAuthn platform passkeys (Touch ID) on macOS: `navigator.credentials.create`/`get` with a platform authenticator. Note which version, what entitlements or signing it needs (e.g. `com.apple.developer.web-browser.public-key-credential`, associated domains), and whether it works for an `https` origin on a domain the owner controls, or only from the main process. Cite primary sources: Electron release notes, docs, issues, and Apple docs.
- [ ] **Step 2: iOS.** Confirm what a native app needs for passkeys on an RP ID: Associated Domains `webcredentials:<rpId>` and `apple-app-site-association` served over public HTTPS at `https://<rpId>/.well-known/apple-app-site-association`. Confirm that the API server can stay Tailscale-only while the RP ID is a public domain that serves only that file.
- [ ] **Step 3: Write the RP ID approach into ADR-0014.**
  - The RP ID is a public domain the owner controls, and it hosts `apple-app-site-association` for iOS.
  - The server stays Tailscale-only.
  - `DIWAN_RP_ID` and `DIWAN_RP_ORIGINS` come from config.
  - Desktop uses what Step 1 found.
  - Embedded Mac mode: which RP ID it uses, and how passkeys move when the owner moves to a server (docs/17 §10).
- [ ] **Step 4: Gate.** If desktop or iOS passkeys are not feasible, stop and report to the owner before Task 9, because unlock-by-passkey depends on them. Otherwise continue. DIW-106 stays server-side either way.

### Task 9: Passkeys — register, sign in, unlock

**Files:**
- Create: `apps/server/src/auth/webauthn.ts`, `apps/server/test/webauthn.ts`, `routes/passkeys.test.ts`
- Modify: `routes/auth.ts`, `auth/store.ts`, the pnpm catalog and `apps/server/package.json` (`@simplewebauthn/server`)

**Interfaces:**
- **Consumes:** Task 6 `request.auth`, Task 7/8 `SignInService`.
- **Produces:**
  - `Webauthn` with `registrationOptions(owner, existing: Passkey[])`, `verifyRegistration(response, expectedChallenge)`, `signInOptions()`, `verifySignIn(response, expectedChallenge, passkey)`. It wraps `generateRegistrationOptions`, `verifyRegistrationResponse`, `generateAuthenticationOptions` and `verifyAuthenticationResponse` with the Global Constraints settings.
  - Challenges are stored in `webauthn_challenges` with a `purpose` of `register`, `sign_in` or `unlock`; a challenge can be consumed once (`UPDATE … WHERE used_at IS NULL AND expires_at > now RETURNING`).
  - Test helper `SoftwareAuthenticator(origin, rpId)`:
    - `register(options): RegistrationResponseJSON` uses `fmt: "none"`, an EC P-256 key from `generateKeyPairSync`, a minimal CBOR encoder in the helper (maps, byte strings, text strings, small ints), and flags `UP|UV|AT`;
    - `assert(options): AuthenticationResponseJSON` signs `authData ‖ SHA-256(clientDataJSON)` with ES256, DER-encoded, and has a `counter` it increments.
- Rules:
  - `addPasskey` saves `deviceId` = the session's device and appends `owner.updated`.
  - `signInWithPasskey` skips TOTP and works during a failed-attempt lock; a failed verification → 401 `unauthorized` and is not counted.
  - `unlockSession` resets `lastActiveAt` on the same session.
  - `getUnlockOptions` with no passkeys → 409 `no_passkey` (the client signs in again with the password and its device credential; a known device means no notification).

- [ ] **Step 1: Write the failing tests** (in `routes/passkeys.test.ts`).
  - "register a passkey, then sign in with it on a new device" (the notification is emitted).
  - "passkey sign-in works while password sign-in is locked".
  - "a challenge cannot be used twice".
  - "a challenge expires after 5 minutes".
  - "creating a challenge deletes the expired ones" (create, clock +6 min, create again; the table holds one row).
  - "an assertion for another origin is refused".
  - "unlock with the passkey after the idle lock" (clock +31 min → `getOwner` 401 `session_locked` → options and unlock → `getOwner` 200).
  - "unlock needs a passkey" (409 `no_passkey`).
  - "unlock does not accept a password" (there is no such route: `POST /v1/auth/unlock` with `{ password }` → 400).
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server exec vitest run src/routes/passkeys.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Add `@simplewebauthn/server` to the `pnpm-workspace.yaml` catalog with an exact version, then run `pnpm install`.
- [ ] **Step 4: Run them and confirm they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): passkey registration, sign-in and unlock (DIW-106)`

### Task 10: TOTP, recovery-code regeneration, devices

**Files:**
- Create: `apps/server/src/routes/devices.ts`, `routes/devices.test.ts`, `routes/totp.test.ts`
- Modify: `routes/auth.ts`, `auth/store.ts`

**Interfaces:**
- **Consumes:** Task 5 `SecretStore`, Task 4 TOTP, Task 6 `StreamRegistry`.
- **Produces:** the routes `startTotpEnrolment`, `confirmTotp`, `disableTotp`, `regenerateRecoveryCodes`, `listDevices`, `revokeDevice` and `confirmDevice`.
- Rules:
  - Enrolment stores the secret as `totp_pending` and returns the URI and base32 once. Confirm, with a valid code, moves it to `totp` (deleting any older one), sets `confirmedAt` and appends `owner.updated`. Disable needs a valid current code and deletes the secret.
  - Regenerate replaces all 10 codes.
  - Revoke sets `devices.revoked_at`, revokes the device's sessions, closes its streams (4401) and appends `device.updated`. Confirm sets `confirmedAt` and appends `device.updated`.
  - Unknown device id → 404 `not_found`.

- [ ] **Step 1: Write the failing tests.**
  - `totp.test.ts`:
    - "TOTP secret is encrypted at rest; only secretRef is stored" (AC). After confirm, `OwnerRecord.parse(await store.getOwnerRecord())` succeeds and `totp.secretRef` is a uuid. A `SELECT` over every text, jsonb and bytea column of every table in the `public` schema finds neither the base32 secret nor its raw bytes.
    - "the enrolment secret is never returned again" (`getOwner` has only `twoStepEnabled: true`).
    - "a TOTP code cannot be reused".
    - "disable needs a valid code".
  - `devices.test.ts`:
    - "revoking a device closes its open event stream" (AC; the second device's StreamClient gets close 4401 and its access token → 401);
    - "revoking a device publishes device.updated";
    - "confirm marks it seen";
    - "listDevices shows revokedAt";
    - "an unknown device is 404".
  - "regenerating recovery codes invalidates the old ones".
- [ ] **Step 2: Run them and confirm they fail.** Run `pnpm --filter @diwan/server test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and confirm they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(server): TOTP, recovery codes and device revoke (DIW-106)`

### Task 11: Docs, end-to-end check, PR

**Files:** `docs/03`, `docs/04`, `docs/08`, `docs/13`, `docs/14`, `docs/15`, `README.md`, `.env.example`, `HANDOFF.md`

- [ ] **Step 1: Update docs.**
  - docs/03 §2.1: the route table gains the new operations and auth; the "Auth: device pairing tokens" line is replaced (ADR-0014); the loopback paragraph is removed; "clients serialise refresh"; close codes 4401/4423.
  - docs/03 §2.1a: sessions, idle lock enforced by the server, the activity rule, and unlock by passkey.
  - docs/04: new fields and `DeviceRecord`.
  - docs/08 §3: `deviceId` on auth notifications.
  - docs/13 §1: argon2 from `node:crypto`, TOTP on `node:crypto` (otplib removed), AES-256-GCM.
  - docs/14: §1 row, §3 (libsodium → AES-256-GCM, key file or Keychain, setup code, lock details, TOTP rule), §3a (the same encryption for host tokens), §3b (pairing deferred, ADR-0014).
  - README: Develop gains `openssl rand -base64 32 > secret.key` and `DIWAN_SECRET_KEY_FILE`.
  - Credit Pwned Passwords in docs/14 §3.
- [ ] **Step 2: Verify.** Run `pnpm verify` (expected 49/49) and `pnpm --filter @diwan/contracts swift` (expected "DiwanAPI is up to date").
- [ ] **Step 3: Manual check of the Compose path.**
  - Run `node apps/server/dist/main.js` with `DIWAN_HOST=0.0.0.0`, a key file and a Postgres 18 container.
  - Check that stderr shows the setup code; that `createOwner` from a non-loopback address works with it; that `GET /v1/events` without a token gives 401; and that SIGTERM shuts down cleanly.
  - Record the log lines in the PR.
- [ ] **Step 4: Open the PR.** Title "DIW-106 Owner auth". Include the AC checklist with test names. Remove `HANDOFF.md` in a final commit once CI is green and the review is done.
