import { describe, expect, it } from "vitest";

import { ServerConnectionError } from "../server-connection/server-connection.js";
import type { ConnectionState } from "./api-shapes.js";
import { Connections, type EmbeddedPlane } from "./connection.js";
import type { Connection, Preferences } from "./preferences-schema.js";

function setup(options: { saved?: Connection | null; signedIn?: boolean } = {}) {
  let saved: Connection | null = options.saved ?? null;
  const log: string[] = [];
  const urls: (string | null)[] = [];
  const places: (string | null)[] = [];
  const states: ConnectionState[] = [];
  let embeddedUrl: string | null = null;
  const embedded: EmbeddedPlane = {
    start: () => {
      log.push("start");
      embeddedUrl = "http://127.0.0.1:4310";
      return Promise.resolve();
    },
    stop: () => {
      log.push("stop");
      embeddedUrl = null;
      return Promise.resolve();
    },
    serverUrl: () => embeddedUrl,
    setupCode: () => ({ code: "ABCD-EFGH-JKMN" }),
  };
  const connections = new Connections({
    preferences: {
      get: () =>
        Promise.resolve({
          version: 1,
          locale: "en",
          connection: saved,
          layout: "conversation",
          firstRun: null,
        }),
      setConnection: (next) => {
        saved = next;
        return Promise.resolve({} as Preferences);
      },
    },
    embedded,
    onServerUrl: (url, place) => {
      urls.push(url);
      places.push(place);
    },
    onChange: (state) => states.push(state),
    signedIn: () => options.signedIn ?? false,
    onError: (error) => {
      throw error;
    },
    check: (input) => {
      if (input.includes("down")) {
        return Promise.reject(new ServerConnectionError("unreachable", "no answer"));
      }
      return Promise.resolve(
        input.includes("owned")
          ? { url: input, version: "0.1.0", next: "sign_in" as const }
          : {
              url: input,
              version: "0.1.0",
              next: "create_owner" as const,
              setupCodeRequired: true,
            },
      );
    },
  });
  return { connections, log, urls, places, states, saved: () => saved };
}

describe("Connections (first run A2)", () => {
  it("starts nothing until the owner picks where Moca Studio runs", async () => {
    const { connections, log, urls } = setup();
    await connections.start();
    expect(connections.state()).toEqual({ kind: "none" });
    expect(log).toEqual([]);
    expect(urls).toEqual([null]);
  });

  it("On this Mac: starts the embedded control plane, remembers it, and hands over its setup code", async () => {
    const { connections, log, saved } = setup();
    await connections.start();
    expect(await connections.useThisMac()).toEqual({ kind: "this_mac" });
    expect(log).toEqual(["start"]);
    expect(saved()).toEqual({ kind: "this_mac" });
    expect(connections.embeddedSetupCode()).toBe("ABCD-EFGH-JKMN");
  });

  it("resumes the saved choice at launch", async () => {
    const mac = setup({ saved: { kind: "this_mac" } });
    await mac.connections.start();
    expect(mac.log).toEqual(["start"]);
    const server = setup({ saved: { kind: "server", url: "https://moca.tailnet.example" } });
    await server.connections.start();
    expect(server.urls).toEqual(["https://moca.tailnet.example"]);
    expect(server.places).toEqual(["https://moca.tailnet.example"]);
    expect(mac.places).toEqual(["this_mac"]);
    expect(server.connections.state()).toEqual({
      kind: "server",
      url: "https://moca.tailnet.example",
      host: "moca.tailnet.example",
    });
    expect(server.connections.embeddedSetupCode()).toBeNull();
  });

  it("On my server: checks first, uses only a server that answers, and stops the embedded one", async () => {
    const { connections, log, urls, saved } = setup({ saved: { kind: "this_mac" } });
    await connections.start();
    expect(await connections.useServer("https://down.example")).toEqual({
      ok: false,
      code: "unreachable",
    });
    expect(saved()).toEqual({ kind: "this_mac" });
    expect(await connections.useServer("https://fresh.example")).toEqual({
      ok: true,
      url: "https://fresh.example",
      next: "create_owner",
      setupCodeRequired: true,
    });
    expect(log).toEqual(["start", "stop"]);
    expect(urls.at(-1)).toBe("https://fresh.example");
    expect(await connections.check("https://owned.example")).toMatchObject({ next: "sign_in" });
  });

  it("never changes where Moca Studio runs while the owner is signed in", async () => {
    const { connections } = setup({ saved: { kind: "this_mac" }, signedIn: true });
    await connections.start();
    await expect(connections.useServer("https://fresh.example")).rejects.toThrow(/refused/);
    await expect(connections.reset()).rejects.toThrow(/refused/);
  });
});
