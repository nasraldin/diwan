import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/** The real Git, found before any test puts a fake one first on PATH. */
const REAL_GIT = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();

export interface FakeGit {
  /** The folder holding the fake `git`; put first on PATH with {@link withPathFirst}. */
  dir: string;
  /** Every call's arguments, one line per call, in order. */
  calls: () => Promise<string[]>;
  /** Rewrites the fake so `git --version` reports `version` from now on. */
  report: (version: string) => Promise<void>;
  cleanup: () => Promise<void>;
}

/**
 * A `git` that reports `version` for `git --version` and passes every other call to the real Git,
 * logging each call's arguments. Only for tests of the runner's Git version check.
 */
export async function fakeGit(version: string): Promise<FakeGit> {
  const dir = await mkdtemp(join(tmpdir(), "diwan-fake-git-"));
  const log = join(dir, "calls.log");
  const script = join(dir, "git");
  const report = (reported: string) =>
    writeFile(
      script,
      [
        "#!/bin/sh",
        `echo "$*" >> '${log}'`,
        `if [ "$1" = "--version" ]; then echo "git version ${reported}"; exit 0; fi`,
        `exec '${REAL_GIT}' "$@"`,
        "",
      ].join("\n"),
      { mode: 0o755 },
    );
  await report(version);
  return {
    dir,
    calls: async () =>
      (await readFile(log, "utf8").catch(() => "")).split("\n").filter((line) => line !== ""),
    report,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

/** Puts `dir` first on this process's PATH; the returned function puts PATH back. */
export function withPathFirst(dir: string): () => Promise<void> {
  const before = process.env["PATH"];
  process.env["PATH"] = `${dir}${delimiter}${before ?? ""}`;
  return () => {
    if (before === undefined) delete process.env["PATH"];
    else process.env["PATH"] = before;
    return Promise.resolve();
  };
}
