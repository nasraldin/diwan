/**
 * Encrypts small secrets with a key the OS keeps for this app. The desktop app implements it
 * with Electron's `safeStorage`, whose key lives in the macOS Keychain (docs/14 §1). The session
 * file uses it. The node's own secret key is kept by the node, not here.
 */
export interface KeyProtector {
  /** Whether real OS protection is available (never a plain-text fallback). */
  isAvailable(): Promise<boolean>;
  encrypt(plainText: string): Promise<Buffer>;
  /** `shouldReEncrypt`: the OS rotated its key; store a fresh encryption. */
  decrypt(encrypted: Buffer): Promise<{ plainText: string; shouldReEncrypt: boolean }>;
}
