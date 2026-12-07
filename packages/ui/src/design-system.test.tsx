import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AccentSwatch,
  AccountMenu,
  BarChart,
  BrandMark,
  CommandPalette,
  Divider,
  DonutChart,
  ErrorState,
  Kbd,
  KeyboardHintRow,
  Skeleton,
  Tag,
  TaskCard,
  ThemeCard,
  Toast,
  Toggle,
  WindowBackdrop,
  WindowControls,
} from "./index.js";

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
    expect(html(<Divider />)).toContain('role="separator"');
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
    expect(html(<BrandMark kind="claude" size={24} />)).toContain("dw-brand-mark");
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
        segments={[{ series: 1, value: 12.4, label: "Claude" }]}
      />,
    );
    expect(donut).toContain("dw-donut-chart");
    expect(donut).toContain(">$12.40<");

    const empty = html(<BarChart title="Spend" state="empty" emptyTitle="No usage" data={[]} />);
    expect(empty).toContain(">No usage<");
  });
});

describe("composite widgets", () => {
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
  });
});
