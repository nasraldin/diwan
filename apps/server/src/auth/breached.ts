import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// From src/auth (tests) and dist/auth (built) the data directory is two levels up.
const DATA_FILE = new URL("../../data/breached-passwords.sha1.txt", import.meta.url);

let hashes: ReadonlySet<string> | undefined;

function load(): ReadonlySet<string> {
  hashes ??= new Set(
    readFileSync(DATA_FILE, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#")),
  );
  return hashes;
}

/** True when the NFC form of the password is on the bundled breached-password list. */
export function isBreached(password: string): boolean {
  const sha1 = createHash("sha1").update(password.normalize("NFC"), "utf8").digest("hex");
  return load().has(sha1.toUpperCase());
}
