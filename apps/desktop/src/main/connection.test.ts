import { describe, expect, it } from "vitest";

import { ServerConnectionError } from "../server-connection/server-connection.js";
import type { ConnectionState } from "./api-shapes.js";
import { Connections, type EmbeddedPlane } from "./connection.js";
import type { Connection, Preferences } from "./preferences-schema.js";

function setup(
  options: {
    saved?: Connection | null;
    signedIn?: boolean;
    localFetch?: typeof fetch;
    remoteFetch?: typeof fetch;
  } = {},
) {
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
    socketFetch: () => options.localFetch,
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
    ...(options.remoteFetch ? { server: { fetch: options.remoteFetch } } : {}),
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
  it("checks owner status on the selected server while the local node stays available", async () => {
    const local = { ownerExists: false, setupCodeRequired: false };
    const remote = { ownerExists: true, setupCodeRequired: false };
    const { connections } = setup({
      saved: { kind: "this_mac" },
      localFetch: () =>
        Promise.resolve(Response.json({ hasOwner: local.ownerExists, setupCodeRequired: false })),
      remoteFetch: () =>
        Promise.resolve(Response.json({ hasOwner: remote.ownerExists, setupCodeRequired: false })),
    });
    await connections.start();
    expect(await connections.authStatus()).toEqual(local);
    await connections.useServer("https://owned.example");
    expect(await connections.authStatus()).toEqual(remote);
    await connections.reset();
    expect(await connections.authStatus()).toBeNull();
  });

  it("starts nothing until the owner picks where Diwan runs", async () => {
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
    const server = setup({ saved: { kind: "server", url: "https://diwan.tailnet.example" } });
    await server.connections.start();
    expect(server.urls).toEqual(["https://diwan.tailnet.example"]);
    expect(server.places).toEqual(["https://diwan.tailnet.example"]);
    expect(mac.places).toEqual(["this_mac"]);
    expect(server.connections.state()).toEqual({
      kind: "server",
      url: "https://diwan.tailnet.example",
      host: "diwan.tailnet.example",
    });
    expect(server.connections.embeddedSetupCode()).toBeNull();
  });

  it("On my server: checks first and uses only a server that answers, leaving this Mac's node running", async () => {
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
    expect(log).toEqual(["start"]);
    expect(urls.at(-1)).toBe("https://fresh.example");
    expect(await connections.check("https://owned.example")).toMatchObject({ next: "sign_in" });
  });

  it("never changes where Diwan runs while the owner is signed in", async () => {
    const { connections } = setup({ saved: { kind: "this_mac" }, signedIn: true });
    await connections.start();
    await expect(connections.useServer("https://fresh.example")).rejects.toThrow(/refused/);
    await expect(connections.reset()).rejects.toThrow(/refused/);
  });
});
