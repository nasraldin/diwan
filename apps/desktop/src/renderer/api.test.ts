import { beforeEach, describe, expect, it, vi } from "vitest";

import { subscribeConnection } from "./api.js";

const bridge = vi.hoisted(() => ({
  onConnected: vi.fn<(callback: (value: boolean) => void) => () => void>(),
  streamStatus: vi.fn<() => Promise<{ connected: boolean; lastSynced: number | null }>>(),
}));
vi.mock("./bridge.js", () => ({ desktop: { api: bridge } }));

describe("the desktop event stream subscription", () => {
  const off = vi.fn();
  beforeEach(() => {
    vi.resetAllMocks();
    bridge.onConnected.mockReturnValue(off);
  });

  it.each([null, 123])(
    "restores the last sync time from the main process (%s)",
    async (lastSynced) => {
      bridge.streamStatus.mockResolvedValue({ connected: false, lastSynced });
      const update = vi.fn<Parameters<typeof subscribeConnection>[0]>();
      const unsubscribe = subscribeConnection(update);
      await Promise.resolve();
      expect(update).toHaveBeenCalledWith({
        connected: false,
        lastSynced: lastSynced === null ? null : new Date(lastSynced),
      });
      unsubscribe();
      expect(off).toHaveBeenCalledOnce();
    },
  );

  it("keeps the live connection if a stale status arrives later", async () => {
    bridge.streamStatus.mockResolvedValue({ connected: false, lastSynced: null });
    const update = vi.fn<Parameters<typeof subscribeConnection>[0]>();
    const unsubscribe = subscribeConnection(update);
    bridge.onConnected.mock.calls[0]?.[0](true);
    await Promise.resolve();
    expect(update).toHaveBeenCalledOnce();
    const state = update.mock.calls[0]?.[0];
    expect(state?.connected).toBe(true);
    expect(state?.lastSynced).toBeInstanceOf(Date);
    unsubscribe();
  });

  it("ignores a status reply after unmount and recovers from an unavailable initial status", async () => {
    bridge.streamStatus
      .mockResolvedValueOnce({ connected: true, lastSynced: 123 })
      .mockRejectedValueOnce(new Error("IPC unavailable"));
    const update = vi.fn<Parameters<typeof subscribeConnection>[0]>();
    subscribeConnection(update)();
    const unsubscribe = subscribeConnection(update);
    await Promise.resolve();
    expect(update).not.toHaveBeenCalled();
    bridge.onConnected.mock.calls[1]?.[0](true);
    expect(update).toHaveBeenCalledOnce();
    unsubscribe();
  });
});
