import {
  type AuthenticationResponseJSON,
  type OwnerRecord,
  Passkey,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@repo/contracts";
import {
  type AuthenticationResponseJSON as LibraryAuthenticationResponse,
  type RegistrationResponseJSON as LibraryRegistrationResponse,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";

/** A WebAuthn challenge lasts 5 minutes (docs/14 §3). */
export const CHALLENGE_TTL_MS = 5 * 60_000;

/** What a challenge is for; an unlock or registration challenge belongs to one session. */
export type ChallengePurpose = "register" | "sign_in" | "unlock";

/** The relying party: the rpID passkeys are bound to and the origins ceremonies may come from. */
export interface WebauthnConfig {
  rpId: string;
  origins: readonly string[];
}

/** A verified new passkey, before it gets a name, a device and a creation time. */
export type NewPasskey = Pick<
  Passkey,
  "id" | "publicKey" | "counter" | "transports" | "deviceType" | "backedUp"
>;

const RP_NAME = "Moca Studio";
const TRANSPORTS = new Set<string>(Passkey.shape.transports.element.options);

const toTransports = (values: readonly string[] | undefined): Passkey["transports"] =>
  (values ?? []).filter((value): value is Passkey["transports"][number] => TRANSPORTS.has(value));

/**
 * The WebAuthn ceremonies (docs/14 §3), wrapping @simplewebauthn/server with Moca Studio's settings:
 * discoverable credentials, user verification required, no attestation, the configured rpID,
 * and only the configured origins. Verification never throws: a failed or malformed response
 * is null, and nothing about it (challenge, assertion, key) is logged.
 */
export class Webauthn {
  private readonly rpId: string;
  private readonly origins: string[];

  constructor(config: WebauthnConfig) {
    this.rpId = config.rpId;
    this.origins = [...config.origins];
  }

  /** Options to add a passkey; the owner's existing passkeys are excluded. */
  async registrationOptions(
    owner: Pick<OwnerRecord, "id" | "email" | "fullName">,
    existing: readonly Passkey[],
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: this.rpId,
      userID: new TextEncoder().encode(owner.id),
      userName: owner.email,
      userDisplayName: owner.fullName,
      timeout: CHALLENGE_TTL_MS,
      attestationType: "none",
      excludeCredentials: existing.map((passkey) => ({
        id: passkey.id,
        transports: passkey.transports,
      })),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    return PublicKeyCredentialCreationOptionsJSON.parse(options);
  }

  /** The new passkey, or null when the response fails any check. */
  async verifyRegistration(
    response: RegistrationResponseJSON,
    expectedChallenge: string,
  ): Promise<NewPasskey | null> {
    if (this.origins.length === 0) return null;
    try {
      const result = await verifyRegistrationResponse({
        // The contract schema has the library's shape, with open strings where it has unions.
        response: response as unknown as LibraryRegistrationResponse,
        expectedChallenge,
        expectedOrigin: this.origins,
        expectedRPID: this.rpId,
        requireUserVerification: true,
      });
      if (!result.verified) return null;
      const { credential, credentialDeviceType, credentialBackedUp } = result.registrationInfo;
      return {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        counter: credential.counter,
        transports: toTransports(credential.transports ?? response.response.transports),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
      };
    } catch {
      return null;
    }
  }

  /**
   * Options to sign in or unlock. Sign-in lists no credentials (the passkey is discoverable);
   * unlock lists the owner's passkeys.
   */
  async signInOptions(
    allow: readonly Passkey[] = [],
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const options = await generateAuthenticationOptions({
      rpID: this.rpId,
      timeout: CHALLENGE_TTL_MS,
      userVerification: "required",
      allowCredentials: allow.map((passkey) => ({
        id: passkey.id,
        transports: passkey.transports,
      })),
    });
    return PublicKeyCredentialRequestOptionsJSON.parse(options);
  }

  /**
   * The passkey's new signature counter, or null when the assertion fails any check (a counter
   * that did not move up, when the authenticator keeps one, is a failure).
   */
  async verifySignIn(
    response: AuthenticationResponseJSON,
    expectedChallenge: string,
    passkey: Passkey,
  ): Promise<{ newCounter: number } | null> {
    if (this.origins.length === 0 || response.id !== passkey.id) return null;
    try {
      const result = await verifyAuthenticationResponse({
        response: response as unknown as LibraryAuthenticationResponse,
        expectedChallenge,
        expectedOrigin: this.origins,
        expectedRPID: this.rpId,
        requireUserVerification: true,
        credential: {
          id: passkey.id,
          publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
          counter: passkey.counter,
          transports: passkey.transports,
        },
      });
      return result.verified ? { newCounter: result.authenticationInfo.newCounter } : null;
    } catch {
      return null;
    }
  }
}
