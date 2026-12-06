import { ApiError, type DomainEvent, Owner, Workspace, WorkspaceList } from "@diwan/contracts";
import { afterEach, describe, expect, it } from "vitest";

import { authHeaders, signUpOwner } from "../../test/auth.js";
import { type TestServer, startTestServer } from "../../test/server.js";

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

async function signedIn(): Promise<{ server: TestServer; headers: Record<string, string> }> {
  const server = await startTestServer();
  servers.push(server);
  const owner = await signUpOwner(server);
  return { server, headers: authHeaders(owner.tokens.accessToken) };
}

function send(
  server: TestServer,
  method: string,
  path: string,
  body: unknown,
  headers: Record<string, string>,
): Promise<Response> {
  return fetch(`${server.url}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const HOME = { name: "Home", color: "tile/indigo", icon: "Home", defaultPresetId: "balanced" };

/** The events written after `seq`, oldest first. */
async function eventsAfter(server: TestServer, seq: number): Promise<DomainEvent[]> {
  const page = await server.eventLog.list(seq, 100);
  return page.events;
}

describe("updateOwner (first run B2)", () => {
  it("changes the timezone, working hours and update preference, and publishes owner.updated", async () => {
    const { server, headers } = await signedIn();
    const before = await server.eventLog.head();
    const response = await send(
      server,
      "PATCH",
      "/v1/owner",
      {
        timezone: "Europe/London",
        workingHours: { days: [1, 2, 3, 4, 5], start: "08:30", end: "17:00" },
        updatePreference: "needs_me_only",
      },
      headers,
    );
    expect(response.status).toBe(200);
    const owner = Owner.parse(await response.json());
    expect(owner.timezone).toBe("Europe/London");
    expect(owner.workingHours).toEqual({ days: [1, 2, 3, 4, 5], start: "08:30", end: "17:00" });
    expect(owner.updatePreference).toBe("needs_me_only");
    const events = await eventsAfter(server, before);
    expect(events.map((event) => event.type)).toEqual(["owner.updated"]);
    expect(events[0]?.payload).toEqual(owner);
  });

  it("changes only the fields sent", async () => {
    const { server, headers } = await signedIn();
    const response = await send(
      server,
      "PATCH",
      "/v1/owner",
      { updatePreference: "everything" },
      headers,
    );
    const owner = Owner.parse(await response.json());
    expect(owner.updatePreference).toBe("everything");
    expect(owner.workingHours).toEqual({ days: [7, 1, 2, 3, 4], start: "09:00", end: "18:00" });
  });

  it("refuses an empty change, an unknown timezone and a signed-out caller", async () => {
    const { server, headers } = await signedIn();
    const empty = await send(server, "PATCH", "/v1/owner", {}, headers);
    expect(empty.status).toBe(400);
    expect(ApiError.parse(await empty.json()).issues[0]?.message).toBe(
      "validation.nothingToUpdate",
    );
    const zone = await send(server, "PATCH", "/v1/owner", { timezone: "Mars/Olympus" }, headers);
    expect(zone.status).toBe(400);
    const anonymous = await send(server, "PATCH", "/v1/owner", { timezone: "Asia/Dubai" }, {});
    expect(anonymous.status).toBe(401);
  });
});

describe("workspaces (first run B3)", () => {
  it("is empty until the first workspace is created, then lists it and publishes workspace.updated", async () => {
    const { server, headers } = await signedIn();
    const list = async () =>
      WorkspaceList.parse(await (await fetch(`${server.url}/v1/workspaces`, { headers })).json())
        .workspaces;
    expect(await list()).toEqual([]);
    const before = await server.eventLog.head();

    const response = await send(server, "POST", "/v1/workspaces", HOME, headers);
    expect(response.status).toBe(201);
    const created = Workspace.parse(await response.json());
    expect(created).toMatchObject({ ...HOME, archivedAt: null });
    expect(await list()).toEqual([created]);
    const events = await eventsAfter(server, before);
    expect(events.map((event) => event.type)).toEqual(["workspace.updated"]);
    expect(events[0]?.payload).toEqual(created);
  });

  it("refuses a second workspace with the same name, ignoring case, and writes nothing", async () => {
    const { server, headers } = await signedIn();
    expect((await send(server, "POST", "/v1/workspaces", HOME, headers)).status).toBe(201);
    const before = await server.eventLog.head();
    const again = await send(
      server,
      "POST",
      "/v1/workspaces",
      { ...HOME, name: " home " },
      headers,
    );
    expect(again.status).toBe(409);
    expect(ApiError.parse(await again.json()).code).toBe("workspace_exists");
    expect(await eventsAfter(server, before)).toEqual([]);
    // The same name typed with a decomposed accent is the same folder name (NFC).
    expect(
      (await send(server, "POST", "/v1/workspaces", { ...HOME, name: "Café" }, headers)).status,
    ).toBe(201);
    expect(
      (await send(server, "POST", "/v1/workspaces", { ...HOME, name: "Cafe\u0301" }, headers))
        .status,
    ).toBe(409);
  });

  it("accepts only the library's colours and icons, a name of 1–40 characters and a preset", async () => {
    const { server, headers } = await signedIn();
    for (const body of [
      { ...HOME, color: "#ff0000" },
      { ...HOME, icon: "Skull" },
      { ...HOME, name: "  " },
      { ...HOME, name: "x".repeat(41) },
      { ...HOME, defaultPresetId: "yolo" },
      { ...HOME, name: "Work/Home" },
      { ...HOME, name: ".." },
      { ...HOME, name: ".hidden" },
      { ...HOME, name: "C:" },
      { ...HOME, name: "Tab\there" },
    ]) {
      expect((await send(server, "POST", "/v1/workspaces", body, headers)).status).toBe(400);
    }
    expect((await send(server, "POST", "/v1/workspaces", HOME, {})).status).toBe(401);
  });
});
