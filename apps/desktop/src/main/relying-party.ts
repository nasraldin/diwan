import { brand } from "@diwan/contracts/brand";
import { z } from "zod";

/**
 * The WebAuthn relying party this app uses (ADR-0014 RP ID, docs/14 §3).
 *
 * Chromium runs `navigator.credentials` only on an https origin whose host is the RP ID or a
 * name under it (a custom scheme such as `diwan://` is refused, and so is the RP ID `localhost`
 * from `https://app.localhost`, because `localhost` alone is not a registrable domain). So the
 * window's page is served at `https://app.<rpId>/` (src/main/protocol.ts), and the embedded API
 * accepts ceremonies from that origin (Touch ID: Chromium reports the page's origin) and from
 * `https://<rpId>` (platform passkeys: Apple reports the associated domain).
 *
 * Where the RP ID comes from, first match wins:
 * 1. `APP_RP_ID` in the environment, in runs from source only (development and tests; a
 *    packaged app ignores the environment, so nothing can move its passkeys elsewhere);
 * 2. `passkeys.rpId` in the app's package.json, written by packaging (electron-builder
 *    `extraMetadata`) from the same variable, so a signed build carries the owner's domain;
 * 3. `diwan.localhost`, a name that never leaves this Mac. Passkeys made under it work only
 *    with this build's test authenticator, never with a real server, so a signed build must set
 *    the owner's domain.
 */
export const DEVELOPMENT_RP_ID = brand.developmentRpId;

/** A bare host name of two or more labels (lower case, no port, no trailing dot). */
const RpId = z
  .string()
  .regex(
    /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/,
  );

/** `<TEAM_ID>.<bundle id>.webauthn`, as in the app's `keychain-access-groups` entitlement. */
const KeychainAccessGroup = z.string().regex(/^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/);

/** What packaging writes under `passkeys` in the app's package.json. */
export const PackagedPasskeys = z
  .object({
    rpId: RpId.nullable().default(null),
    keychainAccessGroup: KeychainAccessGroup.nullable().default(null),
    platformPasskeys: z.boolean().default(false),
  })
  .default({ rpId: null, keychainAccessGroup: null, platformPasskeys: false });
export type PackagedPasskeys = z.infer<typeof PackagedPasskeys>;

export interface RelyingParty {
  rpId: string;
  /** The window's page origin, `https://app.<rpId>`. */
  pageOrigin: string;
  /** What the API accepts in a ceremony's clientDataJSON. */
  serverOrigins: string[];
  /**
   * Touch ID (Secure Enclave) credentials in this keychain access group; null when the build has
   * no `keychain-access-groups` entitlement (development, ad-hoc builds).
   */
  keychainAccessGroup: string | null;
  /** iCloud Keychain passkeys through ASAuthorizationController (Associated Domains). */
  platformPasskeys: boolean;
}

export class RelyingPartyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RelyingPartyConfigError";
  }
}

/** The relying party from the environment and the packaged metadata (see the module comment). */
export function relyingParty(
  env: Readonly<Record<string, string | undefined>>,
  packaged: unknown,
): RelyingParty {
  const metadata = PackagedPasskeys.safeParse(packaged ?? undefined);
  if (!metadata.success) {
    throw new RelyingPartyConfigError("package.json `passkeys` passkey settings are not valid");
  }
  const fromEnv = env["APP_RP_ID"];
  let rpId = metadata.data.rpId ?? DEVELOPMENT_RP_ID;
  if (fromEnv !== undefined && fromEnv !== "") {
    const parsed = RpId.safeParse(fromEnv);
    if (!parsed.success) {
      throw new RelyingPartyConfigError(
        "APP_RP_ID must be a bare lower-case host name with a dot, like diwan.example.com",
      );
    }
    rpId = parsed.data;
  }
  return {
    rpId,
    pageOrigin: `https://app.${rpId}`,
    serverOrigins: [`https://app.${rpId}`, `https://${rpId}`],
    keychainAccessGroup: metadata.data.keychainAccessGroup,
    platformPasskeys: metadata.data.platformPasskeys,
  };
}
