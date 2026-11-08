import { z } from "zod";

import { Base64Url } from "../primitives.js";
import { publish } from "../registry.js";

// WebAuthn Level 3 JSON (https://www.w3.org/TR/webauthn-3/#sctn-parseCreationOptionsFromJSON),
// as @simplewebauthn/server generates and reads it. Required members are typed; optional ones
// are left out when unset (never null: browsers refuse `timeout: null`), and every object is
// loose, so members a newer browser or library adds pass through unchanged.

const PublicKeyType = z.literal("public-key");

/** A credential to allow or exclude. Transports are open text: browsers add new ones. */
const CredentialDescriptor = z.looseObject({
  id: Base64Url,
  type: PublicKeyType,
  transports: z.array(z.string()).optional(),
});

const optionalMembers = {
  timeout: z.int().positive().optional().describe("Milliseconds the browser waits"),
  hints: z.array(z.string()).optional(),
  extensions: z.looseObject({}).optional(),
};

/** What `navigator.credentials.create()` needs to register a passkey. */
export const PublicKeyCredentialCreationOptionsJSON = publish(
  z.looseObject({
    challenge: Base64Url,
    rp: z.looseObject({ name: z.string().min(1), id: z.string().min(1).optional() }),
    user: z.looseObject({
      id: Base64Url,
      name: z.string().min(1),
      displayName: z.string(),
    }),
    pubKeyCredParams: z.array(z.looseObject({ alg: z.int(), type: PublicKeyType })).min(1),
    excludeCredentials: z.array(CredentialDescriptor).optional(),
    authenticatorSelection: z
      .looseObject({
        authenticatorAttachment: z.string().optional(),
        residentKey: z.string().optional(),
        requireResidentKey: z.boolean().optional(),
        userVerification: z.string().optional(),
      })
      .optional(),
    attestation: z.string().optional(),
    attestationFormats: z.array(z.string()).optional(),
    ...optionalMembers,
  }),
  "PublicKeyCredentialCreationOptionsJSON",
  { description: "WebAuthn Level 3 options for creating a passkey" },
);
export type PublicKeyCredentialCreationOptionsJSON = z.infer<
  typeof PublicKeyCredentialCreationOptionsJSON
>;

/** What `navigator.credentials.get()` needs to sign in or unlock with a passkey. */
export const PublicKeyCredentialRequestOptionsJSON = publish(
  z.looseObject({
    challenge: Base64Url,
    rpId: z.string().min(1).optional(),
    allowCredentials: z.array(CredentialDescriptor).optional(),
    userVerification: z.string().optional(),
    ...optionalMembers,
  }),
  "PublicKeyCredentialRequestOptionsJSON",
  { description: "WebAuthn Level 3 options for using a passkey" },
);
export type PublicKeyCredentialRequestOptionsJSON = z.infer<
  typeof PublicKeyCredentialRequestOptionsJSON
>;

const credentialMembers = {
  id: Base64Url,
  rawId: Base64Url,
  authenticatorAttachment: z.string().optional(),
  clientExtensionResults: z.looseObject({}),
  type: PublicKeyType,
};

/** The new passkey the browser returns from `create()`, as `toJSON()` writes it. */
export const RegistrationResponseJSON = publish(
  z.looseObject({
    ...credentialMembers,
    response: z.looseObject({
      clientDataJSON: Base64Url,
      attestationObject: Base64Url,
      authenticatorData: Base64Url.optional(),
      transports: z.array(z.string()).optional(),
      publicKeyAlgorithm: z.int().optional(),
      publicKey: Base64Url.optional(),
    }),
  }),
  "RegistrationResponseJSON",
  { description: "WebAuthn Level 3 JSON of a new passkey" },
);
export type RegistrationResponseJSON = z.infer<typeof RegistrationResponseJSON>;

/** The signed assertion the browser returns from `get()`, as `toJSON()` writes it. */
export const AuthenticationResponseJSON = publish(
  z.looseObject({
    ...credentialMembers,
    response: z.looseObject({
      clientDataJSON: Base64Url,
      authenticatorData: Base64Url,
      signature: Base64Url,
      userHandle: Base64Url.optional(),
    }),
  }),
  "AuthenticationResponseJSON",
  { description: "WebAuthn Level 3 JSON of a passkey assertion" },
);
export type AuthenticationResponseJSON = z.infer<typeof AuthenticationResponseJSON>;
