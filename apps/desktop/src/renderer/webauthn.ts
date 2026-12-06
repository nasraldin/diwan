import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@diwan/contracts";

/**
 * Passkey ceremonies in the page (WebAuthn needs a document with focus). The options come from
 * the server through the main process as WebAuthn JSON; this turns them into the binary form
 * `navigator.credentials` takes and the result back into JSON. Written out by hand rather than
 * with `PublicKeyCredential.parseCreationOptionsFromJSON` / `toJSON()`, so it also works with
 * authenticators that do not implement them (test authenticators).
 */

export type PasskeyFailure =
  /** The owner cancelled the system sheet, or it timed out (NotAllowedError). */
  | "cancelled"
  /** No platform authenticator here (an unsigned build, a Mac without Touch ID). */
  | "unavailable"
  /** This passkey is on this Mac already (InvalidStateError). */
  | "exists"
  | "failed";

export type PasskeyResult<T> = { ok: true; value: T } | { ok: false; failure: PasskeyFailure };

export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.codePointAt(index) ?? 0;
  return bytes;
}

export function bytesToBase64Url(value: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    value instanceof ArrayBuffer
      ? new Uint8Array(value)
      : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  let binary = "";
  for (const byte of bytes) binary += String.fromCodePoint(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

const descriptor = (credential: { id: string; transports?: string[] | undefined }) => ({
  type: "public-key" as const,
  id: base64UrlToBytes(credential.id),
  ...(credential.transports === undefined
    ? {}
    : { transports: credential.transports as AuthenticatorTransport[] }),
});

export function creationOptions(
  json: PublicKeyCredentialCreationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  const { challenge, user, excludeCredentials, ...rest } = json;
  return {
    ...(rest as Omit<PublicKeyCredentialCreationOptions, "challenge" | "user">),
    challenge: base64UrlToBytes(challenge),
    user: { ...user, id: base64UrlToBytes(user.id) },
    excludeCredentials: (excludeCredentials ?? []).map(descriptor),
  };
}

export function requestOptions(
  json: PublicKeyCredentialRequestOptionsJSON,
): PublicKeyCredentialRequestOptions {
  const { challenge, allowCredentials, ...rest } = json;
  return {
    ...(rest as Omit<PublicKeyCredentialRequestOptions, "challenge">),
    challenge: base64UrlToBytes(challenge),
    ...(allowCredentials === undefined
      ? {}
      : { allowCredentials: allowCredentials.map(descriptor) }),
  };
}

function failureOf(error: unknown): PasskeyFailure {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return "cancelled";
  if (name === "InvalidStateError") return "exists";
  if (name === "NotSupportedError" || name === "SecurityError") return "unavailable";
  return "failed";
}

/** True when this window can use a platform authenticator (Touch ID). */
export async function platformAuthenticatorAvailable(): Promise<boolean> {
  try {
    return (
      typeof PublicKeyCredential !== "undefined" &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

interface AttestationLike extends AuthenticatorResponse {
  attestationObject: ArrayBuffer;
  getTransports?: () => string[];
  getAuthenticatorData?: () => ArrayBuffer;
  getPublicKeyAlgorithm?: () => number;
  getPublicKey?: () => ArrayBuffer | null;
}

interface AssertionLike extends AuthenticatorResponse {
  authenticatorData: ArrayBuffer;
  signature: ArrayBuffer;
  userHandle: ArrayBuffer | null;
}

/**
 * A public-key credential by shape: test authenticators may return plain objects rather than
 * `PublicKeyCredential` instances.
 */
function isPublicKeyCredential(value: Credential | null): value is PublicKeyCredential {
  const candidate = value as Partial<PublicKeyCredential> | null;
  return (
    candidate?.type === "public-key" &&
    candidate.rawId !== undefined &&
    candidate.response !== undefined
  );
}

const attachment = (credential: PublicKeyCredential) =>
  credential.authenticatorAttachment === null
    ? {}
    : { authenticatorAttachment: credential.authenticatorAttachment };

const extensions = (credential: PublicKeyCredential) => ({
  ...(typeof credential.getClientExtensionResults === "function"
    ? credential.getClientExtensionResults()
    : {}),
});

/** B1b: makes a passkey with the platform authenticator. */
export async function createPasskey(
  json: PublicKeyCredentialCreationOptionsJSON,
): Promise<PasskeyResult<RegistrationResponseJSON>> {
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({ publicKey: creationOptions(json) });
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
  if (!isPublicKeyCredential(credential)) return { ok: false, failure: "failed" };
  const response = credential.response as AttestationLike;
  const publicKey = response.getPublicKey?.() ?? null;
  return {
    ok: true,
    value: {
      id: credential.id,
      rawId: bytesToBase64Url(credential.rawId),
      type: "public-key",
      ...attachment(credential),
      clientExtensionResults: extensions(credential),
      response: {
        clientDataJSON: bytesToBase64Url(response.clientDataJSON),
        attestationObject: bytesToBase64Url(response.attestationObject),
        ...(response.getTransports === undefined ? {} : { transports: response.getTransports() }),
        ...(response.getAuthenticatorData === undefined
          ? {}
          : { authenticatorData: bytesToBase64Url(response.getAuthenticatorData()) }),
        ...(response.getPublicKeyAlgorithm === undefined
          ? {}
          : { publicKeyAlgorithm: response.getPublicKeyAlgorithm() }),
        ...(publicKey === null ? {} : { publicKey: bytesToBase64Url(publicKey) }),
      },
    },
  };
}

/** Sign in: an assertion from a passkey on this Mac. */
export async function getPasskey(
  json: PublicKeyCredentialRequestOptionsJSON,
): Promise<PasskeyResult<AuthenticationResponseJSON>> {
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.get({ publicKey: requestOptions(json) });
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
  if (!isPublicKeyCredential(credential)) return { ok: false, failure: "failed" };
  const response = credential.response as AssertionLike;
  return {
    ok: true,
    value: {
      id: credential.id,
      rawId: bytesToBase64Url(credential.rawId),
      type: "public-key",
      ...attachment(credential),
      clientExtensionResults: extensions(credential),
      response: {
        clientDataJSON: bytesToBase64Url(response.clientDataJSON),
        authenticatorData: bytesToBase64Url(response.authenticatorData),
        signature: bytesToBase64Url(response.signature),
        ...(response.userHandle === null
          ? {}
          : { userHandle: bytesToBase64Url(response.userHandle) }),
      },
    },
  };
}
