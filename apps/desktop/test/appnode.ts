import { execFile } from "node:child_process";
import { access, readdir, rm } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import { inject } from "vitest";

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

/** Releases a finished Electron fixture's database and archives while keeping its node logs. */
export async function releaseNodeFixture(dataDir: string): Promise<void> {
  if (!isAbsolute(dataDir) || dirname(dataDir) !== inject("testRoot")) {
    throw new Error("Cannot release a node outside this Electron test run");
  }
  const root = join(dataDir, "node");
  const data = join(root, "data");
  const files = await readdir(data).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  const storage = files.filter((name) => name === "postgres" || name === "cache");
  if (storage.length === 0) return;
  // Uninstall must succeed before removing any database files. Tests that will still use the
  // fixture call stopNode instead and keep the service registration and data intact.
  await promisify(execFile)(appnodeBinary(), ["uninstall"], {
    env: { ...process.env, APPNODE_ROOT: root },
  });
  // Windows may still be releasing a PostgreSQL DLL after the service has stopped.
  await Promise.all(
    storage.map((name) =>
      rm(join(data, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 250 }),
    ),
  );
}

/** Uninstalls every isolated node under a test-run root (each folder's `node` directory). */
export async function uninstallNodesUnder(root: string): Promise<void> {
  const folders = await readdir(root).catch(() => [] as string[]);
  await Promise.all(folders.map((folder) => uninstallNode(join(root, folder))));
}
