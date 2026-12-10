import { ProviderAccount, Runner } from "@diwan/contracts";
import { describe, expect, it } from "vitest";

import {
  countdown,
  enrollCommand,
  lastSeen,
  scannedMachine,
  setupChecklist,
  setupTools,
} from "./overview-setup.js";

const RUNNER_ID = "0193a8f2-7c1e-7a3b-9d2f-4b8e1c6a5d01";

function runner(overrides: Partial<Runner> = {}): Runner {
  return Runner.parse({
    id: RUNNER_ID,
    name: "This Mac",
    os: "macos",
    homeFolder: "~/Diwan",
    tools: [
      { name: "claude-code", kind: "agent", version: "2.1.4", signedIn: true, status: "signed_in" },
      { name: "git", kind: "git", version: "2.47.1", signedIn: false, status: "ready" },
      { name: "node", kind: "runtime", version: "26.14.0", signedIn: false, status: "ready" },
    ],
    adapters: [],
    maxConcurrency: 2,
    workspaces: [],
    state: "online",
    ...overrides,
  });
}

function account(state: ProviderAccount["state"]): ProviderAccount {
  return ProviderAccount.parse({
    id: "0193a8f2-7c1e-7a3b-9d2f-4b8e1c6a5d02",
    provider: "claude",
    kind: "localCli",
    label: "Claude Code on This Mac",
    state,
    limits: [],
    runnerId: RUNNER_ID,
  });
}

describe("setupChecklist", () => {
  it("starts at This machine with five required steps ahead", () => {
    const list = setupChecklist([], []);
    expect(list.active).toBe("machine");
    expect(list.completed).toBe(0);
    expect(list.total).toBe(6);
    expect(list.complete).toBe(false);
    expect(list.items.map((item) => item.state)).toEqual([
      "active",
      "pending",
      "pending",
      "locked",
      "locked",
      "locked",
    ]);
    expect(list.minutesLeft).toBe(6);
  });

  it("keeps machines and accounts pending until the first scan", () => {
    const list = setupChecklist([runner({ tools: [] })], [account("active")]);
    expect(list.items[0]?.state).toBe("active");
    expect(list.items[1]?.state).toBe("pending");
    expect(list.items[2]?.state).toBe("pending");
    expect(list.completed).toBe(0);
  });

  it("moves on to agent accounts once a scanned machine is there", () => {
    const list = setupChecklist([runner()], [account("disabled")]);
    expect(list.active).toBe("accounts");
    expect(list.minutesLeft).toBe(2);
  });

  it("is complete once every step that can be done now is done", () => {
    const list = setupChecklist([runner()], [account("active")]);
    expect(list.complete).toBe(true);
    expect(list.active).toBeNull();
    expect(list.completed).toBe(3);
    expect(list.minutesLeft).toBe(0);
    expect(list.items.slice(3).every((item) => item.state === "locked")).toBe(true);
  });

  it("keeps the phone optional", () => {
    expect(setupChecklist([], []).items[5]).toMatchObject({ id: "mobile", optional: true });
  });
});

describe("lastSeen", () => {
  const now = Date.parse("2026-12-07T15:00:00Z");
  it("says how long ago in the largest whole unit", () => {
    expect(lastSeen("2026-12-07T13:00:00Z", now, "en")).toBe("2 hours ago");
    expect(lastSeen("2026-12-07T14:55:00Z", now, "en")).toBe("5 minutes ago");
    expect(lastSeen("2026-12-05T15:00:00Z", now, "en")).toBe("2 days ago");
    expect(lastSeen("2026-12-07T14:59:50Z", now, "en")).toBe("now");
  });

  it("never reads a clock ahead of the machine as the future", () => {
    expect(lastSeen("2026-12-07T15:01:00Z", now, "en")).toBe("now");
  });
});

describe("scannedMachine and setupTools", () => {
  it("prefers a scanned Mac and lists only the agents and Git", () => {
    const linux = runner({ id: "0193a8f2-7c1e-7a3b-9d2f-4b8e1c6a5d03", os: "linux" });
    const mac = runner();
    expect(scannedMachine([linux, mac])?.os).toBe("macos");
    expect(scannedMachine([runner({ tools: [] })])).toBeNull();
    expect(setupTools(mac).map((tool) => tool.name)).toEqual(["claude-code", "git"]);
  });
});

describe("Add a machine", () => {
  it("gives the node's enrol command for the server and the one-time code", () => {
    expect(enrollCommand("https://diwan.example.com", "dwe_abc")).toBe(
      "appnode runner enroll --server https://diwan.example.com --token dwe_abc",
    );
  });

  it("counts down in minutes and seconds and stops at zero", () => {
    expect(countdown(15 * 60_000)).toBe("15:00");
    expect(countdown(872_400)).toBe("14:33");
    expect(countdown(1)).toBe("0:01");
    expect(countdown(-5000)).toBe("0:00");
  });
});
