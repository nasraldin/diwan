import {
  type KeyObject,
  createHash,
  createPrivateKey,
  generateKeyPairSync,
  randomBytes,
  sign,
} from "node:crypto";

import { RunnerConnectHeader, runnerConnectMessage } from "@diwan/contracts";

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

/**
 * Headers that open the runner channel: id, time, a fresh nonce and the signature over them
 * (docs/14 §3a). `clockOffsetMs` corrects a machine clock that is off from the server's.
 */
export function signConnect(
  runnerId: string,
  privateKey: KeyObject,
  clockOffsetMs = 0,
): Record<string, string> {
  const timestamp = new Date(Date.now() + clockOffsetMs).toISOString();
  const nonce = randomBytes(32).toString("base64url");
  const signature = sign(
    null,
    Buffer.from(runnerConnectMessage(runnerId, timestamp, nonce), "utf8"),
    privateKey,
  ).toString("base64url");
  return {
    [RunnerConnectHeader.runnerId]: runnerId,
    [RunnerConnectHeader.timestamp]: timestamp,
    [RunnerConnectHeader.nonce]: nonce,
    [RunnerConnectHeader.signature]: signature,
  };
}
