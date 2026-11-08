// A parent for one guard (with an IPC channel), so a test can SIGKILL the parent.
// Usage: node guard-parent.mjs <guard> <preload> <record> <flag> <program> [args…]
import { spawn } from "node:child_process";

const [guard, preload, record, flag, program, ...args] = process.argv.slice(2);
const child = spawn(
  process.execPath,
  ["--import", preload, guard, "--record", record, "SIGTERM", "500", program, ...args],
  { stdio: ["ignore", "ignore", "pipe", "ipc"], env: { ...process.env, DIWAN_TEST_FLAG: flag } },
);
let stderr = "";
child.stderr.on("data", (chunk) => (stderr += chunk));
child.on("message", () => undefined);
process.stdout.write(`${String(child.pid)}\n`);
setInterval(() => undefined, 1_000);
