// Runs a control plane from the built package in its own Node process, so a test can kill that
// process with SIGKILL.
// Usage: node run-control-plane.mjs <data dir> <temporal path> <guard path> <key protector key, hex>
//        [initdb path, to stand in for Postgres's initdb]
// Prints one JSON line per status. Its key protection is in memory: this is a test fixture.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { postgresBinaries } from "../../dist/control-plane/postgres.js";
import { EmbeddedControlPlane } from "../../dist/index.js";

const [dataDir, temporalPath, guardPath, keyHex, initdbPath] = process.argv.slice(2);
const key = Buffer.from(keyHex, "hex");
const keyProtector = {
  isAvailable: async () => true,
  async encrypt(plainText) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    const body = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), body]);
  },
  async decrypt(encrypted) {
    const decipher = createDecipheriv("aes-256-gcm", key, encrypted.subarray(0, 12));
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const plainText = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
    return { plainText: plainText.toString("utf8"), shouldReEncrypt: false };
  },
};

const controlPlane = new EmbeddedControlPlane({
  dataDir,
  runtime: { nodePath: process.execPath, guardPath },
  temporalPath,
  embeddedEntry: fileURLToPath(import.meta.resolve("@diwan/server/embedded")),
  keyProtector,
  logLevel: "debug",
  // Any free port, never the app's fixed 4310 (see testControlPlane).
  preferredServerPort: null,
  ...(initdbPath === undefined
    ? {}
    : { postgresBinaries: () => ({ ...postgresBinaries(), initdb: initdbPath }) }),
});
controlPlane.subscribe((status) => {
  process.stdout.write(`${JSON.stringify(status)}\n`);
});
await controlPlane.start();
