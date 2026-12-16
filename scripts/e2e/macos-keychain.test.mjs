import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// Source the guest wrapper with a shell function so no host keychain is touched.
const guest = `
  stale="$TMPDIR/diwan-e2e-keychain.old/desktop.keychain-db"
  login="$TMPDIR/login keychain-db"
  touch "$login"
  security() {
    case "$1" in
      default-keychain)
        if [[ $# -eq 3 ]]; then
          case "$STATE" in
            missing) echo "security: SecKeychainCopyDomainDefault user: A default keychain could not be found." >&2; return 1 ;;
            denied) echo "permission denied" >&2; return 1 ;;
            stale) echo "    \\"$stale\\"" ;;
            valid) echo "    \\"$login\\"" ;;
          esac
        else
          if [[ $# -eq 5 ]]; then echo "default: $5"; else echo "default: none"; fi
        fi ;;
      list-keychains)
        if [[ $# -eq 3 ]]; then
          printf '    "%s"\\n' "$stale" "$login"
        else
          shift 4
          echo "list: $*"
        fi ;;
      create-keychain) touch "$4" ;;
      delete-keychain) rm "$2" ;;
      unlock-keychain|set-keychain-settings) ;;
      *) return 1 ;;
    esac
  }
  openssl() { echo fixture; }
  source scripts/e2e/macos-keychain.sh echo ran
`;

for (const state of ["valid", "missing", "stale", "denied"]) {
  test(
    `macOS guest handles a ${state} default keychain`,
    { skip: process.platform === "win32" },
    (t) => {
      const dir = mkdtempSync(join(tmpdir(), "guest-"));
      t.after(() => rmSync(dir, { recursive: true, force: true }));
      const result = spawnSync("bash", ["-c", guest], {
        encoding: "utf8",
        env: { PATH: process.env.PATH, TMPDIR: dir, STATE: state },
      });
      if (state === "denied") {
        assert.equal(result.status, 1);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, /permission denied/);
        return;
      }
      assert.equal(result.status, 0, result.stderr);
      const login = join(dir, "login keychain-db");
      assert.deepEqual(result.stdout.trim().split("\n").slice(-3), [
        "ran",
        "list: " + login,
        "default: " + (state === "valid" ? login : "none"),
      ]);
    },
  );
}
