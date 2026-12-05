import { execFile } from "node:child_process";
import { access, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

/** `appnode` built for this machine (`scripts/build-appnode.mjs`). */
export function appnodeBinary(): string {
  const name = process.platform === "win32" ? "appnode.exe" : "appnode";
  return join(dirname(fileURLToPath(import.meta.url)), "..", "dist", name);
}

async function runAppnode(dataDir: string, args: string[]): Promise<void> {
  const root = join(dataDir, "node");
  try {
    await access(root);
  } catch {
    return;
  }
  const binary = appnodeBinary();
  try {
    await access(binary);
  } catch {
    return;
  }
  await new Promise<void>((resolve) => {
    execFile(binary, args, { env: { ...process.env, APPNODE_ROOT: root } }, () => {
      resolve();
    });
  });
}

/** Controls the installed service for an assertion and propagates command failures. */
export async function controlNode(dataDir: string, command: "stop" | "start"): Promise<void> {
  await promisify(execFile)(appnodeBinary(), [command], {
    env: { ...process.env, APPNODE_ROOT: join(dataDir, "node") },
  });
}

/**
 * Stops the isolated node under a desktop data folder without removing the unit. Quitting the
 * app leaves the node running (DIW-975); e2e must stop it between suites so Postgres does not
 * pile up. Prefer this mid-run: a full uninstall reloads systemd and can cancel a neighbour's
 * bring-up on Linux.
 */
export async function stopNode(dataDir: string): Promise<void> {
  await runAppnode(dataDir, ["stop"]);
}

/**
 * Stops and removes the isolated node under a desktop data folder (`APPNODE_ROOT` =
 * `<dataDir>/node`). Use at global teardown, not between suites.
 */
export async function uninstallNode(dataDir: string): Promise<void> {
  await runAppnode(dataDir, ["uninstall"]);
}

/** Uninstalls every isolated node under a test-run root (each folder's `node` directory). */
export async function uninstallNodesUnder(root: string): Promise<void> {
  const folders = await readdir(root).catch(() => [] as string[]);
  await Promise.all(folders.map((folder) => uninstallNode(join(root, folder))));
}
