import { createServer } from "node:net";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { freePort } from "./processes.js";
import { ControlPlaneState } from "./state.js";

describe("ControlPlaneState", () => {
  it("keeps a chosen port across loads", async () => {
    const path = join(await emptyDataDir(), "state.json");
    const first = new ControlPlaneState(path);
    await first.load();
    const port = await first.port("temporal");
    const second = new ControlPlaneState(path);
    await second.load();
    expect(await second.port("temporal")).toBe(port);
  });

  it("uses the preferred port when free, and another when it is taken", async () => {
    const path = join(await emptyDataDir(), "state.json");
    const preferred = await freePort();
    const state = new ControlPlaneState(path);
    await state.load();
    expect(await state.port("server", preferred)).toBe(preferred);

    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(preferred, "127.0.0.1", resolve));
    try {
      const reloaded = new ControlPlaneState(path);
      await reloaded.load();
      const moved = await reloaded.port("server", preferred);
      expect(moved).not.toBe(preferred);
      expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({ ports: { server: moved } });
    } finally {
      blocker.close();
    }
  });

  it("never gives two names the same port", async () => {
    const state = new ControlPlaneState(join(await emptyDataDir(), "state.json"));
    await state.load();
    const ports = [
      await state.port("postgres"),
      await state.port("temporal"),
      await state.port("temporalHttp"),
      await state.port("temporalMetrics"),
      await state.port("server"),
    ];
    expect(new Set(ports).size).toBe(ports.length);
  });

  it("starts empty from a damaged file", async () => {
    const path = join(await emptyDataDir(), "state.json");
    await writeFile(path, "{ not json");
    const state = new ControlPlaneState(path);
    await state.load();
    expect(state.ports).toEqual({});
  });
});
