import type { SafeStorage } from "electron";

import type { KeyProtector } from "../control-plane/secret-key.js";

/**
 * The server secret key's protection: Electron's `safeStorage`, whose encryption key macOS keeps
 * in the Keychain, out of reach of other apps without the owner's consent. On Linux without a
 * keyring it would fall back to a hard-coded password (`basic_text`); that is refused here.
 * Call only after the app is ready.
 */
export function safeStorageProtector(
  safeStorage: SafeStorage,
  platform: NodeJS.Platform = process.platform,
): KeyProtector {
  return {
    isAvailable() {
      if (platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text") {
        return Promise.resolve(false);
      }
      return Promise.resolve(safeStorage.isAsyncEncryptionAvailable());
    },
    encrypt: (plainText) => safeStorage.encryptStringAsync(plainText),
    async decrypt(encrypted) {
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(encrypted);
      return { plainText: result, shouldReEncrypt };
    },
  };
}
