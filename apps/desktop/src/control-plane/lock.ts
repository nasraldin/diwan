import { createHash } from "node:crypto";
import { closeSync, constants, openSync, realpathSync } from "node:fs";
import { type Server, createServer } from "node:net";

import { ControlPlaneFailure } from "./status.js";

/**
 * `O_EXLOCK` from macOS `<sys/fcntl.h>` (Node does not export it): open(2) takes an exclusive
 * flock on the file atomically; with `O_NONBLOCK` it fails with EAGAIN instead of waiting.
 */
const O_EXLOCK = 0x20;

export interface DataDirLock {
  /** Gives the folder back. Idempotent. */
  release(): Promise<void>;
}

const code = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code;

const locked = (cause?: unknown): ControlPlaneFailure =>
  new ControlPlaneFailure(
    "data_dir_locked",
    null,
    "another control plane holds this data folder",
    cause === undefined ? undefined : { cause },
  );

/** macOS: an exclusive flock on the folder itself, taken by open(2). */
function lockWithFlock(folder: string): DataDirLock {
  let fd: number | null;
  try {
    fd = openSync(folder, constants.O_RDONLY | O_EXLOCK | constants.O_NONBLOCK);
  } catch (error) {
    if (code(error) === "EAGAIN" || code(error) === "EWOULDBLOCK") throw locked(error);
    throw new ControlPlaneFailure("data_dir_unwritable", null, "cannot lock the data folder", {
      cause: error,
    });
  }
  return {
    release() {
      const held = fd;
      fd = null;
      if (held !== null) closeSync(held);
      return Promise.resolve();
    },
  };
}

/** Linux (tests and CI only): a Unix socket in the abstract namespace named after the folder. */
async function lockWithAbstractSocket(folder: string): Promise<DataDirLock> {
  const name = createHash("sha256").update(realpathSync(folder)).digest("hex");
  const server: Server = createServer();
  server.unref();
  await new Promise<void>((resolve, reject) => {
    server.once("error", (error) => {
      reject(code(error) === "EADDRINUSE" ? locked(error) : error);
    });
    server.listen(`\0diwan-data-dir-${name}`, resolve);
  });
  let open = true;
  return {
    async release() {
      if (!open) return;
      open = false;
      await new Promise<void>((resolve) =>
        server.close(() => {
          resolve();
        }),
      );
    },
  };
}

/**
 * Takes the data folder for this process, so two control planes never share one Postgres or
 * Temporal store (Electron's single-instance lock only covers one app name and data folder).
 *
 * The lock is held by the kernel, not by a file's contents: an exclusive `flock` on the
 * control-plane folder (macOS), or an abstract Unix socket bound to its path (Linux). The
 * kernel drops it when the process exits, however it exits, so there is no stale lock to judge
 * or take over, and no file a takeover could move while someone holds it. Descriptors are
 * close-on-exec, so children never inherit it.
 */
export async function acquireDataDirLock(folder: string): Promise<DataDirLock> {
  if (process.platform === "darwin") return lockWithFlock(folder);
  if (process.platform === "linux") return lockWithAbstractSocket(folder);
  throw new ControlPlaneFailure(
    "data_dir_unwritable",
    null,
    `no data-folder lock on ${process.platform}`,
  );
}
