import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChecklistItem, HelpCard, SetupProgress, TreeRow } from "./index.js";

const noop = (): void => undefined;

describe("SetupProgress", () => {
  it("shows the title, the line at the end and a bar filled to the share done", () => {
    const html = renderToStaticMarkup(
      <SetupProgress title="Set up Home" completed={2} total={6} meta="2 of 6" />,
    );
    expect(html).toContain("<h2");
    expect(html).toContain("Set up Home");
    expect(html).toContain("2 of 6");
    expect(html).toContain("inline-size:33.33");
  });

  it("keeps the bar empty when there is nothing to do and full past the end", () => {
    expect(
      renderToStaticMarkup(<SetupProgress title="t" completed={0} total={0} meta="m" />),
    ).toContain("inline-size:0%");
    expect(
      renderToStaticMarkup(<SetupProgress title="t" completed={9} total={6} meta="m" />),
    ).toContain("inline-size:100%");
  });
});

describe("ChecklistItem", () => {
  it("numbers the active step and shows its body while expanded", () => {
    const html = renderToStaticMarkup(
      <ChecklistItem step={1} title="This machine" state="active" expanded onToggle={noop}>
        <p>Body</p>
      </ChecklistItem>,
    );
    expect(html).toContain('data-state="active"');
    expect(html).toContain('data-expanded="true"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain(">1</span>");
    expect(html).toContain("<p>Body</p>");
  });

  it("hides the body while collapsed", () => {
    const html = renderToStaticMarkup(
      <ChecklistItem step={2} title="Machines" state="pending" onToggle={noop}>
        <p>Body</p>
      </ChecklistItem>,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Body");
  });

  it("gives a done step its Change pill", () => {
    const html = renderToStaticMarkup(
      <ChecklistItem
        step={1}
        title="This machine"
        description="Claude Code found"
        state="done"
        action={{ label: "Change", onClick: noop }}
      />,
    );
    expect(html).toContain('class="dw-checklist-item__pill"');
    expect(html).toContain("Change");
    expect(html).toContain("Claude Code found");
  });

  it("never opens a locked step, offers no action, and explains why in a tooltip", () => {
    const html = renderToStaticMarkup(
      <ChecklistItem
        step={5}
        title="First project"
        state="locked"
        expanded
        onToggle={noop}
        action={{ label: "Skip", onClick: noop }}
        why={{ label: "Why?", reason: "Projects need a code host." }}
      >
        <p>Body</p>
      </ChecklistItem>,
    );
    expect(html).not.toContain("Body");
    expect(html).not.toContain("Skip");
    expect(html).not.toContain("aria-expanded");
    const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toContain(`role="tooltip" id="${String(describedBy)}"`);
    expect(html).toContain("Projects need a code host.");
  });
});

describe("HelpCard", () => {
  it("renders its link only with a handler", () => {
    expect(
      renderToStaticMarkup(
        <HelpCard title="What is a workspace?" body="A separate space." actionLabel="Learn more" />,
      ),
    ).not.toContain("Learn more");
    expect(
      renderToStaticMarkup(
        <HelpCard
          title="What is a workspace?"
          body="A separate space."
          actionLabel="Learn more"
          onAction={noop}
        />,
      ),
    ).toContain('class="dw-help-card__action"');
  });
});

describe("TreeRow", () => {
  it("is a static row without a handler and a button with one", () => {
    const still = renderToStaticMarkup(<TreeRow name="~/Diwan" kind="folder" meta="workspace" />);
    expect(still.startsWith("<div")).toBe(true);
    expect(still).toContain('<span class="dw-tree-row__meta">workspace</span>');
    expect(renderToStaticMarkup(<TreeRow name="~/Diwan" kind="folder" onClick={noop} />)).toContain(
      '<button type="button"',
    );
  });
});
