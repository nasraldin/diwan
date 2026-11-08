import { constants } from "node:fs";
import { access, chmod, mkdir } from "node:fs/promises";
import { join } from "node:path";

import { ControlPlaneFailure } from "./status.js";

/**
 * Where the embedded control plane keeps its files, under the app's data folder
 * (`~/Library/Application Support/Diwan`, docs/17 A2). Electron keeps its own files in the same
 * folder, so everything of ours sits in `control-plane/` and `logs/`.
 */
export interface DataLayout {
  root: string;
  controlPlane: string;
  /** Who runs on this folder (pid and start time); one control plane per folder. */
  lockFile: string;
  /** Ports chosen on the first run (kept, so URLs stay the same). */
  stateFile: string;
  /** The 32-byte server secret key, encrypted with a Keychain-held key. */
  secretKeyFile: string;
  /** PGDATA. */
  postgresData: string;
  /** Written only after initdb finished; PGDATA without it is a half-initialised folder. */
  postgresReadyMarker: string;
  /** The Postgres superuser password (0600), made before initdb. */
  postgresPasswordFile: string;
  /** Temporal's SQLite store: workflow state survives restarts. */
  temporalDb: string;
  /** Pids of the native children, so a crash's leftovers can be found and stopped. */
  runDir: string;
  logsDir: string;
}

export function dataLayout(root: string): DataLayout {
  const controlPlane = join(root, "control-plane");
  return {
    root,
    controlPlane,
    lockFile: join(controlPlane, "lock"),
    stateFile: join(controlPlane, "state.json"),
    secretKeyFile: join(controlPlane, "secret-key.bin"),
    postgresData: join(controlPlane, "postgres"),
    postgresReadyMarker: join(controlPlane, "postgres.ready"),
    postgresPasswordFile: join(controlPlane, "postgres.password"),
    temporalDb: join(controlPlane, "temporal", "temporal.db"),
    runDir: join(controlPlane, "run"),
    logsDir: join(root, "logs"),
  };
}

/** Creates the folders (owner-only) and checks they can be written. */
export async function prepareLayout(layout: DataLayout): Promise<void> {
  try {
    for (const dir of [
      layout.root,
      layout.controlPlane,
      join(layout.controlPlane, "temporal"),
      layout.runDir,
      layout.logsDir,
    ]) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
    }
    // Owner-only even when the folder already existed (Electron creates the root itself).
    for (const dir of [layout.root, layout.controlPlane, layout.runDir, layout.logsDir]) {
      await chmod(dir, 0o700);
    }
    await access(layout.controlPlane, constants.W_OK);
    await access(layout.logsDir, constants.W_OK);
  } catch (error) {
    throw new ControlPlaneFailure("data_dir_unwritable", null, "cannot prepare the data folder", {
      cause: error,
    });
  }
}
