import { beforeEach, describe, expect, it, vi } from "vitest";

const inventory = vi.hoisted(() => ({ inventoryLoaded: false, inventoryFailed: false }));
vi.mock("../shell/shell-context.js", () => ({
  useShell: () => ({
    ...inventory,
    ownerName: "Owner",
    activeWorkspace: null,
    runs: [],
    recentRuns: [],
    runners: [],
    accounts: [],
    needsYouRuns: [],
    failed: false,
    refresh: vi.fn(),
  }),
}));

const { render } = await import("../first-run/test-render.js");
const { OverviewScreen } = await import("./overview.js");

describe("workspace Overview inventory", () => {
  beforeEach(() => {
    inventory.inventoryLoaded = false;
    inventory.inventoryFailed = false;
  });

  it("shows loading while data is pending and offers a retry after a failed request", () => {
    const loading = render(OverviewScreen, {});
    expect(loading).toContain('role="status"');
    expect(loading).not.toContain("Try again");

    inventory.inventoryFailed = true;
    const error = render(OverviewScreen, {});
    expect(error).toContain("Couldn’t load setup information");
    expect(error).toContain("Try again");
    expect(error).not.toContain('role="status"');
  });

  it("shows only the first setup step as interactive once an empty inventory loads", () => {
    inventory.inventoryLoaded = true;
    const checklist = render(OverviewScreen, {});
    expect(checklist).toContain('data-state="active"');
    expect(checklist).toContain('data-state="pending"');
    expect(checklist.match(/<button[^>]*class="dw-checklist-item__toggle"/g)).toHaveLength(1);
  });
});
