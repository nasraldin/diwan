// Package builds change cwd to node/, so relative search entries and checkout executables
// must never select the pinned Go tool.
import { findHostExecutable } from "../governance/host-executable.mjs";

export function goExecutable() {
  const executable = findHostExecutable("go");
  if (executable === null)
    throw new Error("Go must be installed outside the checkout and available on PATH");
  return executable;
}
