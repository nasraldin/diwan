import { activityDateTarget } from "./charts.js";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AccentSwatch,
  ActivityHeatmap,
  AccountMenu,
  ApprovalCard,
  AssistantHeader,
  AttachmentChip,
  BarChart,
  BrandMark,
  BudgetMeter,
  ChainRow,
  ChartFrame,
  ColumnHeader,
  CommandPalette,
  type CommandPaletteItem,
  ConfirmationCard,
  DateRange,
  DeliveryRow,
  DeviceSessionRow,
  DiffFileRow,
  DiffLine,
  DispatcherStrip,
  Divider,
  DonutChart,
  ErrorState,
  GraphNode,
  Kbd,
  KeyboardHintRow,
  LibraryItem,
  LicenceCard,
  LineChart,
  LogoWordmark,
  NotificationItem,
  PathField,
  PolicyResolutionRow,
  ProvisioningStep,
  QRBlock,
  QuestionCard,
  RegistryItem,
  SecretField,
  Skeleton,
  SourceChip,
  Tag,
  TaskCard,
  ThemeCard,
  Toast,
  Toggle,
  TokenCountdown,
  TreeRow,
  WindowBackdrop,
  WindowControls,
} from "./index.js";
import { computeSidebarMenuPosition, MENU_ANCHOR_GAP_PX, shouldDismissMenu } from "./menus.js";

const html = (element: React.JSX.Element) => renderToStaticMarkup(element);

describe("primitives", () => {
  it("renders Tag with tone and LTR monospace when mono", () => {
    const markup = html(
      <Tag tone="running" mono>
        DIW-943
      </Tag>,
    );
    expect(markup).toContain('data-tone="running"');
    expect(markup).toContain("dw-mono dw-ltr");
    expect(markup).toContain(">DIW-943<");
  });

  it("renders Divider, Skeleton, ErrorState, Toggle and Toast", () => {
    expect(html(<Divider />)).toBe('<hr class="dw-divider"/>');
    expect(html(<Skeleton shape="card" />)).toContain('data-shape="card"');
    expect(
      html(
        <ErrorState
          title="Failed"
          message="Try again"
          retryLabel="Retry"
          onRetry={() => undefined}
        />,
      ),
    ).toContain(">Failed<");
    const toggle = html(<Toggle checked onChange={() => undefined} label="High contrast" />);
    expect(toggle).toContain('role="switch"');
    expect(toggle).toContain('aria-checked="true"');
    const toast = html(<Toast message="Saved" actionLabel="Undo" onAction={() => undefined} />);
    expect(toast).toContain('role="status"');
    expect(toast).toContain(">Saved<");
  });
});

describe("keyboard hints & chrome", () => {
  it("isolates Kbd keycaps LTR", () => {
    const markup = html(<Kbd>⌘K</Kbd>);
    expect(markup).toContain('<bdi dir="ltr">⌘K</bdi>');
    const row = html(<KeyboardHintRow hints={[{ keys: ["⌘", "K"], label: "Palette" }]} />);
    expect(row).toContain("dw-kbd-hint-row");
    expect(row).toContain(">Palette<");
  });

  it("renders WindowControls, WindowBackdrop and BrandMark", () => {
    const controls = html(
      <WindowControls
        onClose={() => undefined}
        onMinimize={() => undefined}
        onMaximize={() => undefined}
        closeLabel="Close window"
        minimizeLabel="Minimise window"
        maximizeLabel="Zoom window"
      />,
    );
    expect(controls).toContain('data-control="close"');
    expect(controls).toContain('aria-label="Close window"');
    expect(html(<WindowBackdrop kind="wallpaper" />)).toContain('data-kind="wallpaper"');
    expect(html(<WindowBackdrop kind="glow" />)).toContain('data-kind="glow"');
    expect(html(<WindowBackdrop />)).toContain('data-kind="glow"');
    expect(html(<WindowBackdrop kind="glow" />)).toContain("dw-backdrop__glow");
    expect(html(<WindowBackdrop kind="glow" />)).toContain("dw-backdrop__petal--iris");
    // Glow is petals only (same Figma image); Motion adds base + waves.
    expect(html(<WindowBackdrop kind="glow" />)).not.toContain("dw-backdrop__waves");
    expect(html(<WindowBackdrop kind="glow" />)).not.toContain("dw-backdrop__base");
    expect(html(<WindowBackdrop kind="motion" />)).toContain("dw-backdrop__motion");
    expect(html(<WindowBackdrop kind="motion" />)).toContain("dw-backdrop__waves");
    expect(html(<BrandMark kind="claude" size={24} />)).toContain("dw-brand-mark");
  });

  it("groups the available window actions and skips unavailable actions in the tab order", () => {
    const markup = html(<WindowControls onClose={() => undefined} />);
    expect(markup).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Window<\/legend>/u);
    expect(markup).toMatch(/data-control="close" aria-label="Close"\s*><\/button>/u);
    expect(markup).toMatch(/data-control="minimize" aria-label="Minimise" disabled=""/u);
    expect(markup).toMatch(/data-control="zoom" aria-label="Zoom" disabled=""/u);
  });

  it("paints the Auto wordmark in the text colour, at the drawing's proportions", () => {
    const auto = html(<LogoWordmark language="ar" height={36} label="ديوان" />);
    expect(auto).toContain('data-tone="auto"');
    expect(auto).toContain('role="img"');
    expect(auto).toContain('aria-label="ديوان"');
    expect(auto).toContain("diwan-wordmark-ar-auto.svg");
    expect(auto).toContain("inline-size:88px");
    expect(html(<LogoWordmark tone="white" />)).toMatch(/<img[^>]*diwan-wordmark-en-white\.svg/u);
  });
});

describe("appearance cards", () => {
  it("marks selected ThemeCard and AccentSwatch with aria-pressed", () => {
    const card = html(
      <ThemeCard
        label="Dark"
        sampleText="Diwan"
        theme="dark"
        selected
        onSelect={() => undefined}
      />,
    );
    expect(card).toContain('aria-pressed="true"');
    expect(card).toContain('data-theme="dark"');
    const swatch = html(
      <AccentSwatch accent="iris" label="Iris" selected onSelect={() => undefined} />,
    );
    expect(swatch).toContain('aria-pressed="true"');
    expect(swatch).toContain('data-accent="iris"');
  });
});

describe("charts", () => {
  it("moves to the first and last available date in a weekday row with incomplete weeks", () => {
    const weeks = [
      [{ level: 2, title: "Monday" }, { level: 0 }],
      [
        { level: 1, title: "Monday" },
        { level: 1, title: "Tuesday" },
      ],
      [
        { level: 0, title: "Monday" },
        { level: 0, title: "Tuesday" },
      ],
      [{ level: 1, title: "Monday" }],
    ] as const;

    expect(activityDateTarget(weeks, 2, 1, "Home")).toEqual({ week: 1, day: 1 });
    expect(activityDateTarget(weeks, 1, 1, "End")).toEqual({ week: 2, day: 1 });
    expect(activityDateTarget(weeks, 1, 0, "Home")).toEqual({ week: 0, day: 0 });
    expect(activityDateTarget(weeks, 1, 0, "End")).toEqual({ week: 3, day: 0 });
    expect(activityDateTarget(weeks, 1, 1, "ArrowLeft")).toEqual({ week: 0, day: 1 });
    expect(activityDateTarget(weeks, 1, 1, "ArrowRight")).toEqual({ week: 2, day: 1 });
    expect(activityDateTarget(weeks, 1, 1, "ArrowUp")).toEqual({ week: 1, day: 0 });
    expect(activityDateTarget(weeks, 1, 0, "ArrowDown")).toEqual({ week: 1, day: 1 });
    expect(activityDateTarget(weeks, 1, 1, "Enter")).toBeUndefined();
  });

  it("makes named activity cells selectable without adding tab stops to display-only cells", () => {
    const weeks = [[{ level: 2, title: "Monday, 2 runs" }, { level: 0 }]] as const;
    const readOnly = html(<ActivityHeatmap title="Activity" weeks={weeks} />);
    expect(readOnly).toContain('title="Monday, 2 runs"');
    expect(readOnly).not.toContain("<button");

    const selectable = html(
      <ActivityHeatmap
        title="Activity"
        weeks={weeks}
        selectedDay={{ week: 0, day: 0 }}
        onSelectDay={() => undefined}
      />,
    );
    expect(selectable.match(/<button\b/gu)).toHaveLength(1);
    expect(selectable).toContain('aria-label="Monday, 2 runs" aria-pressed="true" tabindex="0"');
  });

  it("keeps one keyboard entry point when activity starts partway through a week", () => {
    const markup = html(
      <ActivityHeatmap
        title="Activity"
        weeks={[
          [{ level: 0 }, { level: 0 }],
          [{ level: 0 }, { level: 2, title: "Tuesday, 2 runs" }],
          [{ level: 1, title: "Monday, 1 run" }],
        ]}
        onSelectDay={() => undefined}
      />,
    );
    expect(markup).toContain('aria-label="Tuesday, 2 runs" aria-pressed="false" tabindex="0"');
    expect(markup).toContain('aria-label="Monday, 1 run" aria-pressed="false" tabindex="-1"');
    expect(markup.match(/tabindex="0"/gu)).toHaveLength(1);
  });

  it("keeps BarChart and DonutChart plot geometry LTR in every direction", () => {
    const bar = html(
      <BarChart
        title="Spend"
        value="$12.40"
        data={[{ label: "Mon", segments: [{ series: 1, value: 8 }], displayValue: "$8.00" }]}
      />,
    );
    expect(bar).toContain('dir="ltr"');
    expect(bar).toContain("dw-bar-chart");

    const donut = html(
      <DonutChart
        title="Mix"
        centerValue="$12.40"
        segments={[{ key: "claude", series: 1, value: 12.4, label: "Claude" }]}
      />,
    );
    expect(donut).toContain("dw-donut-chart");
    expect(donut).toContain(">$12.40<");

    const empty = html(<BarChart title="Spend" state="empty" emptyTitle="No usage" data={[]} />);
    expect(empty).toContain(">No usage<");
  });

  it("stacks only charged usage categories and preserves their proportions", () => {
    const markup = html(
      <BarChart
        title="Spend by run"
        data={[
          {
            id: "first",
            label: "First run",
            segments: [
              { series: 1, value: 0 },
              { series: 2, value: 6 },
              { series: 3, value: 2 },
            ],
          },
          { id: "empty", label: "Second run", segments: [{ series: 1, value: 0 }] },
        ]}
      />,
    );
    expect(markup).not.toContain('data-series="1"');
    expect(markup).toContain('data-series="2" style="block-size:75%"');
    expect(markup).toContain('data-series="3" style="block-size:25%"');
    expect(markup).toContain("Second run");
  });

  it("keeps every trend point inside the plot when the date labels are sparse", () => {
    const markup = html(
      <LineChart
        title="Recorded spend"
        labels={["June"]}
        lines={[{ series: 1, points: [-2, 4, 12] }]}
        maxAxis={8}
      />,
    );
    expect(markup).toContain('role="img" aria-label="Recorded spend"');
    expect(markup).toContain('points="0.0,144.0 270.0,72.0 540.0,0.0"');
  });

  it("keeps the retry control visible when a chart cannot load its data", () => {
    const markup = html(
      <ChartFrame
        title="Spend today"
        state="error"
        errorTitle="Could not load today’s spend"
        errorMessage="The node is temporarily offline."
        retryLabel="Try again"
        onRetry={() => undefined}
      >
        <span>Account breakdown</span>
      </ChartFrame>,
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Could not load today’s spend");
    expect(markup).toContain("The node is temporarily offline.");
    expect(markup).toContain(">Try again</button>");
    expect(markup).not.toContain("Account breakdown");
  });

  it.each(["empty", "loading", "unavailable"] as const)(
    "hides an old usage total, plot and legend when the chart is %s",
    (state) => {
      const markup = html(
        <ChartFrame
          title="Account usage"
          state={state}
          value="$12.40"
          unavailableMessage="This node does not report usage"
          series={[{ key: "provider", label: "Model calls" }]}
        >
          <span>Old usage plot</span>
        </ChartFrame>,
      );
      expect(markup).toContain("Account usage");
      expect(markup).not.toMatch(/\$12\.40|Old usage plot|Model calls/u);
      if (state === "unavailable") expect(markup).toContain("This node does not report usage");
    },
  );

  it("keeps a measured zero on the usage chart without fabricating a ring segment", () => {
    const markup = html(
      <DonutChart
        title="Recorded cost"
        state="zero"
        value="$0.00"
        segments={[
          { key: "model", series: 1, value: 0, label: "Model calls" },
          { key: "adjustment", series: 2, value: -1, label: "Adjustment" },
        ]}
        series={[{ key: "model", label: "Model calls", colorToken: 1 }]}
      />,
    );
    expect(markup).toContain(">$0.00<");
    expect(markup).toContain('role="img" aria-label="Recorded cost"');
    expect(markup).toContain("dw-donut-chart__track");
    expect(markup).toContain(">Model calls<");
    expect(markup).not.toContain("dw-donut-chart__seg");
  });
});

describe("composite widgets", () => {
  it("uses distinct task status tones and keeps the progress fill decorative", () => {
    const statuses = [
      ["running", "running"],
      ["queued", "neutral"],
      ["in-review", "review"],
      ["handoff", "review"],
      ["done", "success"],
      ["blocked", "danger"],
    ] as const;
    for (const [state, tone] of statuses) {
      const task = html(
        <TaskCard
          taskKey="DIW-113"
          title="Verify release assets"
          state={state}
          stateLabel={state}
        />,
      );
      expect(task).toContain(`data-tone="${tone}"`);
      expect(task).toContain(`>${state}<`);
    }
    const running = html(
      <TaskCard
        taskKey="DIW-113"
        title="Verify release assets"
        state="running"
        stateLabel="Running"
        progress={0.37}
        tags={["Release"]}
        agentName="Build agent"
        agentRole="Reviewer"
        meta="2m"
      />,
    );
    expect(running).toContain('class="dw-progress" data-tone="running" aria-hidden="true"');
    expect(running).toContain('style="inline-size:37%"');
    expect(running).toContain(">Release<");
    expect(running).toContain(">Build agent<");
    expect(running).toContain(">Reviewer<");
  });

  it("names the Library actions independently and gives decorative preview images empty alt text", () => {
    const item = html(
      <LibraryItem
        name="Release notes"
        details="Run evidence"
        previewUrl="/fixtures/notes.png"
        favourite
        moreLabel="Actions for release notes"
        onOpen={() => undefined}
        onMore={() => undefined}
      />,
    );
    expect(item).toContain('aria-label="Release notes"');
    expect(item).toContain('aria-label="Actions for release notes"');
    expect(item).toContain('src="/fixtures/notes.png" alt=""');
    const readOnly = html(<LibraryItem name="Run log" details="Archived evidence" />);
    expect(readOnly).toContain(">Run log<");
    expect(readOnly).not.toContain("<button");
  });

  it("reports a measured budget and displays only the licence actions a caller supplied", () => {
    const budget = html(
      <BudgetMeter
        title="Release budget"
        consumedAndLimit="$20 / $50"
        percent={0.4}
        policyLabel="Require approval"
        remainingLabel="Remaining"
        remainingValue="$30"
      />,
    );
    expect(budget).toContain('style="inline-size:40%"');
    expect(budget).toContain(">$20 / $50<");
    expect(budget).toContain(">Require approval<");
    expect(budget).toContain("Remaining:");
    expect(budget).toContain('dir="ltr" class="dw-mono">$30<');
    const licence = html(
      <LicenceCard
        name="Team reporting"
        edition="Enterprise"
        status="Expired"
        statusTone="danger"
        ends="Expired yesterday"
        unlocks="Team usage export"
        primaryActionLabel="Renew"
        onPrimaryAction={() => undefined}
        secondaryActionLabel="View terms"
      />,
    );
    expect(licence).toContain(">Expired yesterday<");
    expect(licence).toContain(">Team usage export<");
    expect(licence).toContain(">Renew<");
    expect(licence).not.toContain(">View terms<");
  });

  it("offers keyboard focus for card titles and keeps card actions separate", () => {
    const task = html(
      <TaskCard
        taskKey="DIW-747"
        title="Review deployment"
        state="needs-you"
        stateLabel="Needs you"
        question="Publish the release?"
        onClick={() => undefined}
        onAnswer={() => undefined}
        answerLabel="Answer"
      />,
    );
    expect(task).toContain('<button type="button" class="dw-card-open">Review deployment</button>');
    expect(task).toContain(">Answer<");
    expect(task.match(/<button\b/gu)).toHaveLength(2);

    const notification = html(
      <NotificationItem
        severity="critical"
        title="Build failed"
        body="The integration test reported a failure."
        timestamp="10:15"
        onSelect={() => undefined}
        onArchive={() => undefined}
      />,
    );
    expect(notification).toContain(
      '<button type="button" class="dw-card-open">Build failed</button>',
    );
    expect(notification).toContain('aria-label="Archive"');
    expect(notification.match(/<button\b/gu)).toHaveLength(2);
  });

  it("separates attachment removal and device revocation from the displayed identity", () => {
    const attachment = html(
      <AttachmentChip
        kind="task"
        label="DIW-747"
        removeLabel="Remove DIW-747 attachment"
        onRemove={() => undefined}
      />,
    );
    expect(attachment).toContain('class="dw-mono dw-ltr">DIW-747<');
    expect(attachment).toContain('aria-label="Remove DIW-747 attachment"');
    expect(html(<AttachmentChip kind="screenshot" label="Test failure" />)).not.toContain(
      "dw-attachment-chip__remove",
    );

    const current = html(
      <DeviceSessionRow
        name="Build Mac"
        detail="Last used now"
        current
        currentLabel="Current device"
      />,
    );
    expect(current).toContain(">Current device<");
    expect(current).not.toContain("<button");
    const remote = html(
      <DeviceSessionRow
        name="Phone"
        detail="Last used yesterday"
        kind="mobile"
        actionLabel="Revoke device"
        onAction={() => undefined}
      />,
    );
    expect(remote).toContain(">Revoke device<");
    expect(remote).not.toContain(">Current device<");
  });

  it("renders source citations and distinguishes disabled items and failed setup steps", () => {
    const source = html(<SourceChip kind="run" label="DIW-747 · Run 3" />);
    expect(source).toContain('<button type="button"');
    expect(source).toContain(">DIW-747 · Run 3<");

    const registry = html(
      <RegistryItem
        kind="connector"
        name="Repository events"
        description="Updates from the project repository"
        meta="GitHub"
        enabled={false}
        actionLabel="Enable"
        onAction={() => undefined}
      />,
    );
    expect(registry).toContain(">Off<");
    expect(registry).toContain(">GitHub<");
    expect(registry).toContain(">Enable<");

    const failed = html(
      <ProvisioningStep label="Check out repository" state="failed" detail="Branch unavailable" />,
    );
    expect(failed).toContain('data-state="failed"');
    expect(failed).toContain(">Branch unavailable<");
    const pending = html(<ProvisioningStep label="Build workspace" state="pending" />);
    expect(pending).toContain('data-state="pending"');
    expect(pending).not.toContain("dw-prov-step__detail");
  });

  it("renders TaskCard, CommandPalette and AccountMenu", () => {
    const task = html(
      <TaskCard
        taskKey="DIW-1"
        title="Wire design tokens"
        state="needs-you"
        stateLabel="Needs you"
        question="Approve schema?"
      />,
    );
    expect(task).toContain('data-state="needs-you"');
    expect(task).toContain(">DIW-1<");
    expect(task).toContain(">Approve schema?<");

    const palette = html(
      <CommandPalette
        open={false}
        onOpenChange={() => undefined}
        query=""
        onQueryChange={() => undefined}
        placeholder="Search…"
        items={[]}
        noResultsTitle="Nothing matched"
        hints={[]}
      />,
    );
    expect(palette).toContain("dw-cmd-palette");

    const menu = html(
      <AccountMenu
        open
        onClose={() => undefined}
        name="Nasr"
        handle="nasr@example.com"
        roleLabel="Owner"
        groups={[
          [
            {
              id: "sign-out",
              icon: "Lock",
              label: "Sign out",
              danger: true,
              onSelect: () => undefined,
            },
          ],
        ]}
      />,
    );
    expect(menu).toContain(">Nasr<");
    expect(menu).toContain(">Sign out<");

    const menuChild = {} as EventTarget;
    const triggerChild = {} as EventTarget;
    const outside = {} as EventTarget;
    const fakeMenu = { contains: (node: unknown) => node === menuChild } as unknown as HTMLElement;
    const fakeTrigger = {
      contains: (node: unknown) => node === triggerChild,
    } as unknown as HTMLElement;
    expect(shouldDismissMenu(menuChild, fakeMenu, fakeTrigger)).toBe(false);
    expect(shouldDismissMenu(triggerChild, fakeMenu, fakeTrigger)).toBe(false);
    expect(shouldDismissMenu(outside, fakeMenu, fakeTrigger)).toBe(true);

    const trigger = { top: 500, right: 280, bottom: 548, left: 16 };
    const menuSize = { width: 280, height: 200 };
    const viewport = { width: 1280, height: 800 };
    const ltr = computeSidebarMenuPosition(trigger, menuSize, viewport, { rtl: false });
    expect(ltr.insetInlineStart).toBe(280 + MENU_ANCHOR_GAP_PX);
    expect(ltr.insetBlockEnd).toBe(800 - 548);
    const mirrored = {
      ...trigger,
      left: viewport.width - trigger.right,
      right: viewport.width - trigger.left,
    };
    const rtl = computeSidebarMenuPosition(mirrored, menuSize, viewport, { rtl: true });
    expect(rtl.insetInlineStart).toBe(ltr.insetInlineStart);
    expect(rtl.insetBlockEnd).toBe(ltr.insetBlockEnd);
    const tall = computeSidebarMenuPosition(trigger, { width: 280, height: 700 }, viewport, {
      rtl: false,
    });
    expect(tall.insetBlockEnd).toBe(800 - 700 - 8);
  });

  it("keeps a flyout in the viewport after the window shrinks in either direction", () => {
    const viewport = { width: 460, height: 360 };
    const menu = { width: 280, height: 200 };
    const trigger = { top: 280, bottom: 328, left: 16, right: 270 };
    const rtlTrigger = {
      ...trigger,
      left: viewport.width - trigger.right,
      right: viewport.width - trigger.left,
    };
    const expected = { insetInlineStart: 172, insetBlockEnd: 32 };

    expect(computeSidebarMenuPosition(trigger, menu, viewport)).toEqual(expected);
    expect(computeSidebarMenuPosition(rtlTrigger, menu, viewport, { rtl: true })).toEqual(expected);
  });
});

describe("approval controls", () => {
  const decline = {
    title: "Publish release",
    reason: "This release needs a decision",
    approveOnceLabel: "Approve this release",
    denySubmitLabel: "Confirm denial",
    onApproveOnce: () => undefined,
    onDeny: () => undefined,
  };

  it("requires a reason before submitting a denial and removes competing actions", () => {
    const markup = html(
      <ApprovalCard
        {...decline}
        highRisk
        status="pending"
        statusLabel="Decision needed"
        initiallyDenying
        multilineDenyNote
        denyNoteRequired
        denyPlaceholder="Release reason"
        cancelDenyLabel="Back to decision"
      />,
    );
    expect(markup).toContain('data-tone="danger"');
    expect(markup).toMatch(/<textarea\b[^>]*required=""/u);
    expect(markup).toMatch(/<button\b[^>]*disabled=""[^>]*><span>Confirm denial/u);
    expect(markup).toContain("Back to decision");
    expect(markup).not.toContain("Approve this release");
  });

  it.each(["decided", "expired"] as const)(
    "keeps a %s approval reviewable without action buttons",
    (status) => {
      const markup = html(
        <ApprovalCard
          {...decline}
          evidence="Production release 3.2"
          status={status}
          statusLabel={status === "decided" ? "Decision recorded" : "Expired"}
        />,
      );
      expect(markup).toContain("Production release 3.2");
      expect(markup).not.toContain("<button");
    },
  );
});

describe("Command Palette search", () => {
  const onSelect = () => undefined;
  const basic = {
    open: true,
    onOpenChange: onSelect,
    onQueryChange: onSelect,
    placeholder: "Find a command",
    noResultsTitle: "No commands found",
    hints: [],
  };
  const exact: CommandPaletteItem = {
    id: "run",
    group: "Runs",
    icon: "Activity",
    title: "Run details",
    matchKey: "DIW-943",
    onSelect,
  };
  const related: CommandPaletteItem = {
    id: "summary",
    group: "Actions",
    icon: "List",
    title: "Read the project summary",
    keywords: "DIW-943",
    onSelect,
  };

  it("selects the exact run key before a related command when the query uses full-width characters", () => {
    const markup = html(
      <CommandPalette {...basic} query="  ＤＩＷ－９４３  " items={[related, exact]} />,
    );
    const buttons = markup.match(/<button\b[^>]*role="option"[^>]*>[\s\S]*?<\/button>/gu);
    expect(buttons).toHaveLength(2);
    expect(buttons?.[0]).toContain('aria-selected="true"');
    expect(buttons?.[0]).toContain("Run details");
    expect(buttons?.[1]).toContain("Read the project summary");
  });

  it("offers the supplied recovery command and makes Ask the default for an unmatched query", () => {
    const markup = html(
      <CommandPalette
        {...basic}
        query="unavailable report"
        items={[exact]}
        fallback={{
          items: [{ ...related, title: "Open activity history" }],
          description: "Search the retained activity for older reports.",
        }}
        askLabel="Ask the assistant"
        onAskAssistant={onSelect}
      />,
    );
    const buttons = markup.match(/<button\b[^>]*role="option"[^>]*>[\s\S]*?<\/button>/gu);
    expect(markup).toContain("No commands found");
    expect(markup).toContain("Search the retained activity for older reports.");
    expect(markup).not.toContain("Run details");
    expect(buttons).toHaveLength(2);
    expect(buttons?.[0]).toContain("Open activity history");
    expect(buttons?.[0]).toContain('aria-selected="false"');
    expect(buttons?.[1]).toContain("Ask the assistant");
    expect(buttons?.[1]).toContain('aria-selected="true"');
  });
});

describe("domain Figma pattern families", () => {
  it.each([
    ["done", "Done", "success"],
    ["failed", "Failed", "danger"],
    ["running", "Running", "running"],
    ["queued", "Queued", "neutral"],
  ] as const)("shows a %s Graph task with its status label and tone", (state, label, tone) => {
    const markup = html(
      <GraphNode taskKey="DIW-747" title="Verify coverage" state={state} stateLabel={label} />,
    );
    expect(markup).toContain(`data-state="${state}"`);
    expect(markup).toContain(`class="dw-tag" data-tone="${tone}">${label}</span>`);
  });

  it("renders work, diff and chain components", () => {
    expect(
      html(<ColumnHeader title="In progress" count={3} state="wip-exceeded" wipLabel="WIP" />),
    ).toContain('data-state="wip-exceeded"');
    expect(html(<DispatcherStrip summary="Dispatching" count={2} />)).toContain("dw-dispatcher");
    expect(
      html(<DiffFileRow path="src/main.ts" additions={12} deletions={3} selected />),
    ).toContain('data-selected="true"');
    expect(
      html(<DiffLine kind="add" oldLine="" newLine={10} content="export const x = 1;" />),
    ).toContain('dir="ltr"');
    expect(html(<ChainRow order={1} provider="Claude" accountName="Personal" />)).toContain(
      "dw-chain-row",
    );
  });

  it("renders form, pairing, assistant and policy resolution components", () => {
    expect(
      html(<SecretField label="Token" value="abc" onToggleReveal={() => undefined} />),
    ).toContain('type="password"');
    expect(
      html(<DateRange start="2026-12-01" end="2026-12-07" onChange={() => undefined} />),
    ).toContain('dir="ltr"');
    expect(html(<PathField label="Repo" value="/Users/nasr/Sources/diwan" />)).toContain(
      "dw-path-field",
    );
    expect(html(<TreeRow name="packages" kind="folder" expanded />)).toContain("dw-tree-row");
    expect(
      html(
        <QRBlock
          label="Pair"
          matrix={[
            [true, false],
            [false, true],
          ]}
        />,
      ),
    ).toContain("dw-qr-block__svg");
    expect(html(<TokenCountdown label="Expires in" secondsRemaining={125} />)).toContain(">02:05<");
    expect(
      html(<QuestionCard question="Continue?" state="waiting" onSubmitAnswer={() => undefined} />),
    ).toContain('data-state="waiting"');
    expect(
      html(<DeliveryRow channel="Telegram" statusLabel="Delivered" timestamp="10:15" />),
    ).toContain("dw-delivery-row");
    expect(
      html(
        <PolicyResolutionRow
          state="effective"
          scopeLabel="Project"
          valueLabel="Ask"
          reason="Project rule"
        />,
      ),
    ).toContain('data-state="effective"');
    expect(
      html(
        <AssistantHeader
          title="Robot"
          mode="quick"
          modeLabels={{ quick: "Quick", deep: "Deep", basic: "Basic" }}
        />,
      ),
    ).toContain("dw-assistant-header");
    expect(
      html(
        <ConfirmationCard
          title="Stop run?"
          description="Stops active process"
          risk="high"
          confirmLabel="Stop"
          cancelLabel="Cancel"
          onConfirm={() => undefined}
          onCancel={() => undefined}
        />,
      ),
    ).toContain('data-risk="high"');
  });
});

describe("Assistant mode", () => {
  it("names the native group and exposes the selected mode", () => {
    const markup = html(
      <AssistantHeader
        title="Robot"
        mode="deep"
        modeLabels={{ quick: "Quick", deep: "Deep", basic: "Basic" }}
        onModeChange={() => undefined}
      />,
    );
    expect(markup).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Robot<\/legend>/u);
    expect(markup).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Quick<\/button>/u);
    expect(markup).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Deep<\/button>/u);
  });
});
