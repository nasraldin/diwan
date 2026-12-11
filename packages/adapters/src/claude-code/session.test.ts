import { mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  PROJECT_IMPORTS_MAX,
  PROJECT_INSTRUCTIONS_MAX_BYTES,
  prepareSession,
  projectInstructions,
} from "./session.js";

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const dispose of cleanup.splice(0)) await dispose();
});

async function folder(): Promise<string> {
  const path = await realpath(await mkdtemp(join(tmpdir(), "diwan-session-test-")));
  cleanup.push(() => rm(path, { recursive: true, force: true }));
  return path;
}

describe("prepareSession", () => {
  it("uses the owner's user settings, Diwan's settings and no MCP servers, from outside the worktree", async () => {
    const workdir = await folder();
    const session = await prepareSession(workdir, "0b5e5a52-0000-4000-8000-000000000000");
    cleanup.push(() => session.dispose());
    expect(session.args).toEqual([
      "--setting-sources",
      "user",
      "--settings",
      join(session.folder, "settings.json"),
      "--strict-mcp-config",
      "--mcp-config",
      join(session.folder, "mcp.json"),
    ]);
    expect(session.folder.startsWith(workdir)).toBe(false);
    expect((await stat(session.folder)).mode & 0o777).toBe(0o700);
    expect(JSON.parse(await readFile(join(session.folder, "mcp.json"), "utf8"))).toEqual({
      mcpServers: {},
    });
    expect(session.instructions).toEqual([]);
    await session.dispose();
    await expect(stat(session.folder)).rejects.toThrow();
  });

  it("puts the repository's CLAUDE.md into the system prompt from a file of its own", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "CLAUDE.md"), "Use British spelling.\n");
    const session = await prepareSession(workdir, "0b5e5a52-0000-4000-8000-000000000000");
    cleanup.push(() => session.dispose());
    const file = session.args[session.args.indexOf("--append-system-prompt-file") + 1] ?? "";
    expect(file).toBe(join(session.folder, "project-instructions.md"));
    expect(await readFile(file, "utf8")).toContain("## CLAUDE.md\n\nUse British spelling.");
    expect(session.instructions).toEqual(["CLAUDE.md"]);
  });
});

describe("projectInstructions", () => {
  it("reads CLAUDE.md and .claude/CLAUDE.md, and AGENTS.md only when there is neither", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "AGENTS.md"), "Agents file.");
    expect((await projectInstructions(workdir)).files).toEqual(["AGENTS.md"]);
    await mkdir(join(workdir, ".claude"));
    await writeFile(join(workdir, ".claude", "CLAUDE.md"), "Inner.");
    await writeFile(join(workdir, "CLAUDE.md"), "Outer.");
    const both = await projectInstructions(workdir);
    expect(both.files).toEqual(["CLAUDE.md", ".claude/CLAUDE.md"]);
    expect(both.text).toContain("Outer.");
    expect(both.text).toContain("Inner.");
    expect(both.text).not.toContain("Agents file.");
  });

  it("replaces an import line with the imported file, one level deep", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "AGENTS.md"), "Shared rules.\n@NESTED.md\n");
    await writeFile(join(workdir, "NESTED.md"), "Nested rules.");
    await writeFile(join(workdir, "CLAUDE.md"), "# Rules\n@AGENTS.md\n@missing.md\n");
    const result = await projectInstructions(workdir);
    expect(result.files).toEqual(["CLAUDE.md", "AGENTS.md"]);
    expect(result.text).toContain("Shared rules.\n@NESTED.md");
    expect(result.text).not.toContain("Nested rules.");
    expect(result.text).toContain("@missing.md");
  });

  it("never reads a file outside the worktree, through a link or an import", async () => {
    const workdir = await folder();
    const outside = await folder();
    await writeFile(join(outside, "secret.txt"), "TOP SECRET");
    await symlink(join(outside, "secret.txt"), join(workdir, "CLAUDE.md"));
    expect(await projectInstructions(workdir)).toEqual({ text: "", files: [] });
    await rm(join(workdir, "CLAUDE.md"));
    await writeFile(
      join(workdir, "CLAUDE.md"),
      `@${join(outside, "secret.txt")}\n@../${outside.split("/").at(-1) ?? ""}/secret.txt\n`,
    );
    expect((await projectInstructions(workdir)).text).not.toContain("TOP SECRET");
  });

  it("follows a link to a file inside the worktree", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "AGENTS.md"), "Linked rules.");
    await symlink("AGENTS.md", join(workdir, "CLAUDE.md"));
    expect((await projectInstructions(workdir)).text).toContain("Linked rules.");
  });

  it("shares one import order and de-duplicates sources across both instruction sections", async () => {
    const workdir = await folder();
    await mkdir(join(workdir, ".claude"));
    await writeFile(join(workdir, "CLAUDE.md"), "Root rules.\n@shared.md\n");
    await writeFile(join(workdir, ".claude", "CLAUDE.md"), "Other rules.\n@shared.md\n@local.md\n");
    await writeFile(join(workdir, "shared.md"), "Shared text.");
    await writeFile(join(workdir, "local.md"), "Additional text.");

    const { text, files } = await projectInstructions(workdir);
    expect(files).toEqual(["CLAUDE.md", ".claude/CLAUDE.md", "shared.md", "local.md"]);
    expect(text.match(/Shared text\./gu)).toHaveLength(1);
    expect(text).toContain("## CLAUDE.md\n\nRoot rules.\nShared text.");
    expect(text).toContain("## .claude/CLAUDE.md\n\nOther rules.\n@shared.md\nAdditional text.");
  });

  it("caps the instructions at their limit", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "CLAUDE.md"), "x".repeat(PROJECT_INSTRUCTIONS_MAX_BYTES * 4));
    const { text } = await projectInstructions(workdir);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROJECT_INSTRUCTIONS_MAX_BYTES);
    expect(text).toContain("Diwan left out the rest");
  });

  it("reads each imported file once, however often it is imported", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "big.md"), "B".repeat(100_000));
    await writeFile(join(workdir, "CLAUDE.md"), "@big.md\n".repeat(5_000));
    const { text, files } = await projectInstructions(workdir);
    expect(files).toEqual(["CLAUDE.md", "big.md"]);
    expect(text.split("B".repeat(100_000)).length - 1).toBe(1);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROJECT_INSTRUCTIONS_MAX_BYTES);
  });

  it("follows at most a fixed number of imports", async () => {
    const workdir = await folder();
    const names = Array.from(
      { length: PROJECT_IMPORTS_MAX + 10 },
      (_, index) => `r${String(index)}.md`,
    );
    for (const name of names) await writeFile(join(workdir, name), `rule ${name}`);
    await writeFile(join(workdir, "CLAUDE.md"), names.map((name) => `@${name}`).join("\n"));
    const { files, text } = await projectInstructions(workdir);
    expect(files).toHaveLength(1 + PROJECT_IMPORTS_MAX);
    expect(text).toContain(`@${names.at(-1) ?? ""}`);
  });

  it("never reads more of a huge imported file than the budget left", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "huge.md"), "H".repeat(PROJECT_INSTRUCTIONS_MAX_BYTES * 8));
    await writeFile(join(workdir, "CLAUDE.md"), "Intro.\n@huge.md\n@other.md\n");
    await writeFile(join(workdir, "other.md"), "Never reached.");
    const { text, files } = await projectInstructions(workdir);
    expect(files).toEqual(["CLAUDE.md", "huge.md"]);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROJECT_INSTRUCTIONS_MAX_BYTES);
    expect(text).not.toContain("Never reached.");
    expect(text).toContain("Diwan left out the rest");
  });

  it("a file longer than the budget still gives its beginning: the first rules survive", async () => {
    const workdir = await folder();
    await writeFile(
      join(workdir, "CLAUDE.md"),
      `Rule 1: never push to main.\n${"filler ".repeat(PROJECT_INSTRUCTIONS_MAX_BYTES)}`,
    );
    const { text, files } = await projectInstructions(workdir);
    expect(files).toEqual(["CLAUDE.md"]);
    expect(text).toContain("Rule 1: never push to main.");
    expect(text).toContain("Diwan left out the rest");
  });

  it("an imported file longer than what is left gives its beginning too", async () => {
    const workdir = await folder();
    await writeFile(
      join(workdir, "big.md"),
      `Imported rule A.\n${"z".repeat(PROJECT_INSTRUCTIONS_MAX_BYTES)}`,
    );
    await writeFile(join(workdir, "CLAUDE.md"), "Top rule.\n@big.md\n");
    const { text } = await projectInstructions(workdir);
    expect(text).toContain("Top rule.");
    expect(text).toContain("Imported rule A.");
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROJECT_INSTRUCTIONS_MAX_BYTES);
  });

  it("counts the budget in UTF-8 bytes and never splits a character", async () => {
    const workdir = await folder();
    await writeFile(join(workdir, "CLAUDE.md"), "قاعدة ".repeat(PROJECT_INSTRUCTIONS_MAX_BYTES));
    const { text } = await projectInstructions(workdir);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(PROJECT_INSTRUCTIONS_MAX_BYTES);
    expect(text).not.toContain("\uFFFD");
    expect(text).toContain("قاعدة");
  });
});
