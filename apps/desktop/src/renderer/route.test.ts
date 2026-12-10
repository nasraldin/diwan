import { describe, expect, it } from "vitest";

import { parseRoute, type Route, routeToHash } from "./route.js";
import { desktopWorkflows } from "./workflow-routes.js";

describe("desktop navigation", () => {
  it("round-trips the canonical sidebar and installation routes", () => {
    const links = {
      home: "#/",
      overview: "#/overview",
      board: "#/board",
      agents: "#/agents",
      usage: "#/usage",
      library: "#/library",
      "new-project": "#/projects/new",
      workspaces: "#/workspaces",
      system: "#/system",
      members: "#/members",
      machines: "#/machines",
      "app-usage": "#/app/usage",
      "app-settings": "#/app/settings",
      lifecycle: "#/lifecycle",
    } as const;
    for (const [page, hash] of Object.entries(links)) {
      const route = parseRoute(hash);
      expect(route).toEqual({ page });
      expect(routeToHash(route)).toBe(hash);
    }
  });

  it("round-trips each workflow and keeps the requested tab when it is valid", () => {
    for (const [screen, [path]] of Object.entries(desktopWorkflows)) {
      const route = parseRoute(`#${path}`);
      expect(route).toEqual({ page: "workflow", screen });
      expect(routeToHash(route)).toBe(`#${path}`);
    }
    const selected: Route = { page: "workflow", screen: "system-controls", section: "resources" };
    expect(parseRoute(routeToHash(selected))).toEqual(selected);
    expect(parseRoute("#/system/controls?section=Resources%2Fother")).toEqual({
      page: "workflow",
      screen: "system-controls",
    });
  });

  it("distinguishes new projects from existing project sections and run links", () => {
    const runId = "01900000-0000-7000-8000-000000000001";
    const links = [
      [{ page: "project", projectId: "release-check" }, "#/projects/release-check"],
      [
        { page: "project", projectId: "release-check", section: "requirements" },
        "#/projects/release-check/requirements",
      ],
      [{ page: "run", runId }, `#/runs/${runId}`],
      [{ page: "design" }, "#/design"],
      [{ page: "design", screen: "settings-page" }, "#/design/settings-page"],
    ] as const satisfies ReadonlyArray<readonly [Route, string]>;
    for (const [route, hash] of links) {
      expect(parseRoute(hash)).toEqual(route);
      expect(routeToHash(route)).toBe(hash);
    }
    for (const hash of ["#/unknown", "#/overview?other=value", "#/runs/not-a-run", "#__proto__"]) {
      expect(parseRoute(hash)).toEqual({ page: "home" });
    }
  });
});
