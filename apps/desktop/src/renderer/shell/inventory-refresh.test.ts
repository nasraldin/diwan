import type { ProviderAccount, Runner } from "@diwan/contracts";
import { describe, expect, it, vi } from "vitest";

import { createInventoryRefresh } from "./inventory-refresh.js";

describe("workspace inventory requests", () => {
  it("reports machine and account failures independently and can retry each request", async () => {
    const runners = vi
      .fn<() => Promise<Runner[]>>()
      .mockRejectedValueOnce(new Error("machine list unavailable"))
      .mockResolvedValueOnce([])
      .mockResolvedValue([]);
    const accounts = vi
      .fn<() => Promise<ProviderAccount[]>>()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("account list unavailable"))
      .mockResolvedValue([]);
    const onRunners = vi.fn();
    const onAccounts = vi.fn();
    const refresh = createInventoryRefresh({ runners, accounts }, { onRunners, onAccounts });

    await refresh.load();
    expect(onRunners).toHaveBeenLastCalledWith({ status: "error" });
    expect(onAccounts).toHaveBeenLastCalledWith({ status: "ready", items: [] });

    await refresh.load();
    expect(onRunners).toHaveBeenLastCalledWith({ status: "ready", items: [] });
    expect(onAccounts).toHaveBeenLastCalledWith({ status: "error" });

    await refresh.load();
    expect(onRunners).toHaveBeenLastCalledWith({ status: "ready", items: [] });
    expect(onAccounts).toHaveBeenLastCalledWith({ status: "ready", items: [] });
  });

  it("keeps the newer result when requests from before reconnect finish afterwards", async () => {
    const oldRunners = Promise.withResolvers<Runner[]>();
    const oldAccounts = Promise.withResolvers<ProviderAccount[]>();
    const runners = vi
      .fn<() => Promise<Runner[]>>()
      .mockReturnValueOnce(oldRunners.promise)
      .mockResolvedValueOnce([]);
    const accounts = vi
      .fn<() => Promise<ProviderAccount[]>>()
      .mockReturnValueOnce(oldAccounts.promise)
      .mockRejectedValueOnce(new Error("account list unavailable after reconnect"));
    const onRunners = vi.fn();
    const onAccounts = vi.fn();
    const refresh = createInventoryRefresh({ runners, accounts }, { onRunners, onAccounts });

    const old = refresh.load();
    await refresh.load();
    oldRunners.reject(new Error("old connection closed"));
    oldAccounts.resolve([]);
    await old;

    expect(onRunners.mock.calls).toEqual([[{ status: "ready", items: [] }]]);
    expect(onAccounts.mock.calls).toEqual([[{ status: "error" }]]);
  });

  it("keeps a machine update that arrives while the current list is loading", async () => {
    const pending = Promise.withResolvers<Runner[]>();
    const machine: Runner = {
      id: "01900000-0000-7000-8000-000000000001",
      name: "Build machine",
      os: "linux",
      homeFolder: "/home/runner/Diwan",
      tools: [],
      adapters: [],
      maxConcurrency: 1,
      workspaces: [],
      state: "online",
      lastHeartbeatAt: null,
    };
    const onRunners = vi.fn();
    const refresh = createInventoryRefresh(
      { runners: () => pending.promise, accounts: () => Promise.resolve([]) },
      { onRunners, onAccounts: vi.fn() },
    );

    const loading = refresh.load();
    await refresh.recordRunner(machine);
    pending.resolve([{ ...machine, state: "offline" }]);
    await loading;

    expect(onRunners).toHaveBeenCalledWith({ status: "ready", items: [machine] });
  });

  it("checks the enrolled list on offline events, retaining disconnected machines and removing revoked ones", async () => {
    const machine: Runner = {
      id: "01900000-0000-7000-8000-000000000001",
      name: "Build machine",
      os: "linux",
      homeFolder: "/home/runner/Diwan",
      tools: [],
      adapters: [],
      maxConcurrency: 1,
      workspaces: [],
      state: "offline",
      lastHeartbeatAt: null,
    };
    const onRunners = vi.fn();
    const runners = vi.fn<() => Promise<Runner[]>>().mockResolvedValueOnce([machine]);
    const stale = Promise.withResolvers<Runner[]>();
    runners.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([]);
    const inventory = createInventoryRefresh(
      { runners, accounts: () => Promise.resolve([]) },
      { onRunners, onAccounts: vi.fn() },
    );

    await inventory.recordRunner(machine);
    expect(onRunners).toHaveBeenLastCalledWith({ status: "ready", items: [machine] });

    const loading = inventory.load();
    await inventory.recordRunner(machine);
    stale.resolve([machine]);
    await loading;
    expect(onRunners).toHaveBeenLastCalledWith({ status: "ready", items: [] });
  });
});
