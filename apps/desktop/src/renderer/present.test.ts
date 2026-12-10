import { Provider, RunPauseReason, RunnerToolName } from "@diwan/contracts";
import { catalogs, locales } from "@diwan/i18n";
import { describe, expect, it } from "vitest";

import {
  KNOWN_RUN_ERRORS,
  agentOfProvider,
  greetingKey,
  needsAttention,
  runErrorKey,
  runRowState,
  toolLabel,
} from "./present.js";

it("keeps waiting runs and recent failures visible without duplicating a run", () => {
  const waiting = { id: "a", state: "waiting" } as const;
  const failed = { id: "b", state: "failed" } as const;
  const running = { id: "c", state: "running" } as const;
  expect(needsAttention([waiting, running], [failed, waiting, running])).toEqual([waiting, failed]);
});

describe("run errors in the page's language (DIW-113 R4)", () => {
  it("has English and Arabic text for every failure code it claims to know", () => {
    for (const code of KNOWN_RUN_ERRORS) {
      const key = runErrorKey(code);
      expect(key, code).not.toBeNull();
      for (const locale of locales) {
        expect(
          catalogs[locale][key as keyof (typeof catalogs)["en"]],
          `${locale} ${code}`,
        ).toBeTruthy();
      }
    }
    expect(runErrorKey("HANDOFF_MISSING")).toBe("run.error.handoffMissing");
  });

  it("falls back for an unknown code and for errors without one", () => {
    expect(runErrorKey("SOMETHING_NEW")).toBeNull();
    expect(runErrorKey(undefined)).toBeNull();
    for (const locale of locales) {
      expect(catalogs[locale]["run.error.unknown"]).toBeTruthy();
      expect(catalogs[locale]["run.error.details"]).toBeTruthy();
    }
  });

  it("has text for every pause reason", () => {
    for (const reason of RunPauseReason.options) {
      for (const locale of locales) {
        for (const kind of ["reason", "summary"]) {
          const key = `run.paused.${kind}.${reason}` as keyof (typeof catalogs)["en"];
          expect(catalogs[locale][key], `${locale} ${kind} ${reason}`).toBeTruthy();
        }
      }
    }
  });
});

describe("agent names (DIW-113 R9)", () => {
  it("come from the account's provider, never from parsing its label", () => {
    expect(Provider.options.map((provider) => agentOfProvider(provider).name)).toEqual([
      "Claude Code",
      "Codex",
      "Gemini CLI",
      "opencode",
    ]);
  });
});

describe("setup checklist text (DIW-112)", () => {
  it("names every scanned tool, and a tool it does not know by its own name", () => {
    expect(RunnerToolName.options.map(toolLabel)).toEqual([
      "Claude Code",
      "Codex",
      "opencode",
      "Gemini CLI",
      "Git",
      "GitHub CLI",
      "glab",
      "Node.js",
      "pnpm",
      "Python",
      ".NET",
      "Swift",
    ]);
    expect(toolLabel("zig")).toBe("zig");
  });

  it("greets by the time of day", () => {
    expect(greetingKey(new Date(2026, 11, 7, 9))).toBe("home.greeting.morning");
    expect(greetingKey(new Date(2026, 11, 7, 14))).toBe("home.greeting.afternoon");
    expect(greetingKey(new Date(2026, 11, 7, 20))).toBe("home.greeting.evening");
  });
});

it("shows a distinct row state for runs that are queued, waiting, or paused", () => {
  expect(runRowState("starting")).toBe("Queued");
  expect(runRowState("queued")).toBe("Queued");
  expect(runRowState("waiting")).toBe("Waiting");
  expect(runRowState("paused")).toBe("Paused");
  expect(runRowState("rate_limited")).toBe("Paused");
  expect(runRowState("running")).toBe("Running");
});
