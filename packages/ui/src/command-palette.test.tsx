import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CommandPalette, type CommandPaletteProps } from "./command-palette.js";

const noop = (): void => undefined;
const items = [
  {
    id: "review",
    group: "Actions",
    title: "Review DIW-147",
    subtitle: "Release engineering",
    icon: "Shield",
    onSelect: noop,
  },
  {
    id: "task",
    group: "Tasks",
    title: "Fix refund rules",
    matchKey: "DIW-147",
    icon: "Board",
    onSelect: noop,
  },
  {
    id: "library",
    group: "Navigation",
    title: "Library",
    icon: "File Code",
    onSelect: noop,
  },
] as const satisfies CommandPaletteProps["items"];

function renderPalette(query: string, options: Partial<CommandPaletteProps> = {}): string {
  return renderToStaticMarkup(
    <CommandPalette
      open
      query={query}
      onQueryChange={noop}
      onOpenChange={noop}
      placeholder="Search commands"
      noResultsTitle="No matching commands"
      suggestLabel={(word) => `Did you mean ${word}?`}
      items={items}
      hints={[]}
      {...options}
    />,
  );
}

describe("Command Palette matching", () => {
  it("promotes a normalized exact task key over other commands about the task", () => {
    const html = renderPalette("ＤＩＷ－１４７");
    expect(html).toMatch(
      /aria-selected="true"[^>]*>[\s\S]*?Fix refund rules[\s\S]*?Review DIW-147/,
    );
    expect(html).not.toContain("No matching commands");
  });

  it("requires every search term but allows them to match different fields", () => {
    const html = renderPalette("release review");
    expect(html).toContain("Review DIW-147");
    expect(html).not.toContain("Fix refund rules");
    expect(html).not.toContain("Library");
  });

  it.each(["libary", "libraryy", "libravy", "librayr"])(
    "shows a spelling suggestion without calling %s an exact match",
    (query) => {
      const html = renderPalette(query);
      expect(html).toContain("No matching commands");
      expect(html).toContain("Did you mean library?");
      expect(html).toContain("Library");
    },
  );

  it("shows a prefix match directly while the title is being typed", () => {
    const html = renderPalette("librar");
    expect(html).toContain("Library");
    expect(html).not.toContain("No matching commands");
    expect(html).not.toContain("Did you mean");
  });

  it("uses an explicit fallback ahead of a spelling suggestion", () => {
    const html = renderPalette("libary", {
      fallback: { items: [items[1]], description: "A recent task may help" },
    });
    expect(html).toContain("A recent task may help");
    expect(html).toContain("Fix refund rules");
    expect(html).not.toContain("Did you mean");
    expect(html).not.toContain("Library");
  });

  it("does not offer a spelling suggestion for a multi-term miss", () => {
    const html = renderPalette("librar missing");
    expect(html).toContain("No matching commands");
    expect(html).not.toContain("Did you mean");
    expect(html).not.toContain("Library");
  });
});
