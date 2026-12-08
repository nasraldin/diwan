import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  Breadcrumb,
  CountBadge,
  Icon,
  ICONS,
  KpiTile,
  LanguageSwitch,
  NavItem,
  Progress,
  RunRow,
  RunnerItem,
  Sidebar,
  Tabs,
} from "./index.js";

const html = (element: React.JSX.Element) => renderToStaticMarkup(element);

describe("Icon", () => {
  it("draws every library icon as one currentColor stroke on a 20 × 20 grid", () => {
    for (const name of Object.keys(ICONS) as (keyof typeof ICONS)[]) {
      const markup = html(<Icon name={name} />);
      expect(markup).toContain('viewBox="0 0 20 20"');
      expect(markup).toContain('stroke="currentColor"');
      expect(markup).toContain('aria-hidden="true"');
    }
  });
});

describe("NavItem", () => {
  it("marks the current destination and shows its label when expanded", () => {
    const markup = html(<NavItem label="Home" icon="Home" active />);
    expect(markup).toContain('aria-current="page"');
    expect(markup).toContain(">Home<");
    expect(markup).not.toContain("aria-label");
  });

  it("collapsed: icon only, the label is the accessible name, a count becomes a dot", () => {
    const markup = html(<NavItem label="Board" icon="Board" mode="Collapsed" count="3" />);
    expect(markup).toContain('aria-label="Board"');
    expect(markup).not.toContain(">Board<");
    expect(markup).toContain("dw-nav-item__dot");
    expect(markup).not.toContain(">3<");
  });
});

describe("Sidebar", () => {
  it("uses Icon/Sidebar RTL in Arabic and reports the expanded state", () => {
    const rtl = html(
      <Sidebar
        mode="Expanded"
        direction="rtl"
        label="nav"
        toggleLabel="toggle"
        onToggle={() => undefined}
      >
        <span />
      </Sidebar>,
    );
    expect(rtl).toContain(ICONS["Sidebar RTL"].d);
    expect(rtl).toContain('aria-expanded="true"');
    const ltr = html(
      <Sidebar
        mode="Collapsed"
        direction="ltr"
        label="nav"
        toggleLabel="toggle"
        onToggle={() => undefined}
      >
        <span />
      </Sidebar>,
    );
    expect(ltr).toContain(ICONS.Sidebar.d);
    expect(ltr).toContain('data-mode="collapsed"');
  });
});

describe("RunnerItem", () => {
  it("speaks its state; collapsed it is one labelled image", () => {
    const expanded = html(
      <RunnerItem name="This Mac" meta="2 runs" state="Busy" stateLabel="Busy" />,
    );
    expect(expanded).toContain('data-state="busy"');
    expect(expanded).toContain('class="dw-visually-hidden">Busy<');
    const collapsed = html(
      <RunnerItem
        name="This Mac"
        meta="2 runs"
        state="Offline"
        stateLabel="Offline"
        mode="Collapsed"
      />,
    );
    expect(collapsed).toContain('class="dw-visually-hidden">This Mac · 2 runs · Offline<');
  });
});

describe("Breadcrumb", () => {
  it("marks the last item current and points the separator along the reading direction", () => {
    const ltr = html(
      <Breadcrumb
        label="Breadcrumb"
        direction="ltr"
        items={[
          { id: "home", content: "Home" },
          { id: "today", content: "Today" },
        ]}
      />,
    );
    expect(ltr).toContain('aria-current="page">Today<');
    expect(ltr).toContain(ICONS["Chevron Right"].d);
    const rtl = html(
      <Breadcrumb
        label="Breadcrumb"
        direction="rtl"
        items={[
          { id: "a", content: "a" },
          { id: "b", content: "b" },
        ]}
      />,
    );
    expect(rtl).toContain(ICONS["Chevron Left"].d);
  });
});

describe("CountBadge", () => {
  it("carries its Figma tone", () => {
    expect(html(<CountBadge count="3" tone="Attention" />)).toContain('data-tone="attention"');
  });
});

describe("review fixes (DIW-113 R5, R7)", () => {
  it("Tabs point aria-controls only at the panel that exists (the selected one)", () => {
    const markup = html(
      <Tabs
        items={[
          { id: "timeline", label: "Timeline", icon: "Activity" },
          { id: "terminal", label: "Terminal" },
        ]}
        selected="timeline"
        onSelect={() => undefined}
        label="Run"
        idPrefix="run"
      />,
    );
    expect(markup.match(/aria-controls=/g)).toHaveLength(1);
    expect(markup).toContain('aria-controls="run-panel-timeline"');
    expect(markup).not.toContain("dw-tabs__rule");
    expect(markup).toContain('aria-hidden="true"');
  });

  it("Language Switch is one tab stop: only the chosen language is focusable", () => {
    const markup = html(<LanguageSwitch value="ar" onChange={() => undefined} label="Language" />);
    expect(markup).toMatch(/aria-checked="true" tabindex="0"[^>]*data-value="ar"/);
    expect(markup).toMatch(/aria-checked="false" tabindex="-1"[^>]*data-value="en"/);
  });

  it("Run Row isolates the title and activity, which may be in either language", () => {
    const markup = html(
      <RunRow
        agent={<span />}
        taskKey="RUN-1"
        title="قواعد الاسترداد"
        activity="Writing tests"
        state="Running"
        criteria={null}
        cost="$0.42"
        onOpen={() => undefined}
      />,
    );
    expect(markup).toContain('<bdi class="dw-run-row__title">قواعد الاسترداد</bdi>');
    expect(markup).toContain('<bdi class="dw-run-row__activity-text">Writing tests</bdi>');
  });

  it("Run Row writes a cost figure left to right, and a cost sentence in the page's direction", () => {
    const row = (cost: string | { text: string; figure: boolean }) =>
      html(
        <RunRow
          agent={<span />}
          taskKey="RUN-1"
          title="t"
          activity="a"
          state="Running"
          criteria={null}
          cost={cost}
          onOpen={() => undefined}
        />,
      );
    expect(row("$0.42")).toContain('<bdi class="dw-run-row__cost" dir="ltr">$0.42</bdi>');
    expect(row({ text: "≈ $0.42", figure: true })).toContain('dir="ltr">≈ $0.42</bdi>');
    expect(row({ text: "116.5K من الرموز · بلا سعر", figure: false })).toContain(
      // Not a bdi (dir=auto would resolve LTR from the leading figure): it inherits RTL.
      '<span class="dw-run-row__cost dw-run-row__cost--text">116.5K من الرموز · بلا سعر</span>',
    );
  });
});

describe("KpiTile and Progress (DIW-114)", () => {
  it("writes the figure left to right with its label and caption", () => {
    const markup = html(<KpiTile label="Total cost" value="≈ $18.40" caption="Estimated" />);
    expect(markup).toContain('<bdi class="dw-kpi-tile__value" dir="ltr">≈ $18.40</bdi>');
    expect(markup).toContain(">Total cost<");
    expect(markup).toContain('data-tone="secondary"');
  });

  it("fills from the start side, clamped, hidden from assistive technology", () => {
    expect(html(<Progress value={0.42} />)).toContain("inline-size:42%");
    expect(html(<Progress value={7} tone="Warning" />)).toContain("inline-size:100%");
    expect(html(<Progress value={Number.NaN} />)).toContain("inline-size:0%");
    expect(html(<Progress value={0.5} />)).toContain('aria-hidden="true"');
  });
});
