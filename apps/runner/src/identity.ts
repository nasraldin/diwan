import {
  type KeyObject,
  createHash,
  createPrivateKey,
  generateKeyPairSync,
  sign,
} from "node:crypto";

import { runnerConnectMessage } from "@diwan/contracts";

import type { KeyStore } from "./keystore.js";

/** A new Ed25519 key pair; the private half goes to the keychain, the public half to the server. */
export function newKeyPair(): { publicKey: string; privateKey: KeyObject; keyId: string } {
  const pair = generateKeyPairSync("ed25519");
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  return {
    publicKey: der.toString("base64url"),
    privateKey: pair.privateKey,
    // Names the key in the keychain; derived from the public half, so it reveals nothing.
    keyId: `key-${createHash("sha256").update(der).digest("hex").slice(0, 32)}`,
  };
}

export async function storePrivateKey(
  store: KeyStore,
  keyId: string,
  privateKey: KeyObject,
): Promise<void> {
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  await store.set(keyId, der.toString("base64"));
}

export async function loadPrivateKey(store: KeyStore, keyId: string): Promise<KeyObject> {
  const value = await store.get(keyId);
  if (value === null) {
    throw new Error(
      `This machine’s key ${keyId} is not in its ${store.kind}; enroll the machine again`,
    );
  }
  return createPrivateKey({ key: Buffer.from(value, "base64"), format: "der", type: "pkcs8" });
}

/** The signature that answers the server's challenge on the runner channel (docs/14 §3a). */
export function signChallenge(runnerId: string, privateKey: KeyObject, nonce: string): string {
  return sign(
    null,
    Buffer.from(runnerConnectMessage(runnerId, nonce), "utf8"),
    privateKey,
  ).toString("base64url");
}
