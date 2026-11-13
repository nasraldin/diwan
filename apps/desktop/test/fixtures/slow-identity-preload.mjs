// Test preload for the guard: holds it inside its start-time lookup (execFileSync "/bin/ps")
// for 1.5 s and writes the child's pid to $DIWAN_TEST_FLAG first, so a test can kill the
// guard's parent at exactly that moment. "$DIWAN_TEST_FLAG.done" marks the end of the hold, so
// the test can prove its kill landed inside it. The real ps still answers.
import cp from "node:child_process";
import { writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const original = cp.execFileSync;
cp.execFileSync = function (file, args, ...rest) {
  // Guard calls `/bin/ps` by absolute path (secure-development: no PATH lookup).
  if ((file === "ps" || file === "/bin/ps") && process.env.DIWAN_TEST_FLAG) {
    writeFileSync(process.env.DIWAN_TEST_FLAG, String(args.at(-1)));
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_500);
    writeFileSync(`${process.env.DIWAN_TEST_FLAG}.done`, "");
  }
  return original.call(this, file, args, ...rest);
};
syncBuiltinESMExports();
