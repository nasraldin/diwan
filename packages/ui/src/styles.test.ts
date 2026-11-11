import { readFile, readdir } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const stylesDir = new URL("./styles/", import.meta.url);

async function sheets(): Promise<[string, string][]> {
  const names = (await readdir(stylesDir)).filter((name) => name.endsWith(".css"));
  return Promise.all(
    names.map(
      async (name) => [name, await readFile(new URL(name, stylesDir), "utf8")] as [string, string],
    ),
  );
}

describe("@diwan/ui styles (docs/16 §4)", () => {
  it("use logical properties only", async () => {
    const physical =
      /(^|[\s;{])(margin|padding|border)-(left|right|top|bottom)\b|(^|[\s;{])(left|right|top|bottom)\s*:|text-align:\s*(left|right)|float:\s*(left|right)/m;
    for (const [name, css] of await sheets()) expect(css, name).not.toMatch(physical);
  });

  it("take colours from @diwan/tokens only (effects.css holds the Figma effect styles)", async () => {
    for (const [name, css] of await sheets()) {
      if (name === "effects.css") continue;
      expect(css, name).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });

  it("colours the Terminal from theme tokens, as the library part does (DIW-860)", async () => {
    const css = await readFile(new URL("run.css", stylesDir), "utf8");
    const rules = [...css.matchAll(/^([^{}\n]*\.dw-terminal[^{}]*)\{([^}]*)\}/gm)];
    const colours = rules.flatMap(([, selector = "", body = ""]) =>
      [...body.matchAll(/^\s*(background|color|border):[^;]*var\((--dw-[a-z-]+)\)/gm)].map(
        ([, property, token]) => `${selector.trim()} ${String(property)} ${String(token)}`,
      ),
    );
    expect(colours).toEqual([
      ".dw-terminal border --dw-border-default",
      ".dw-terminal background --dw-bg-surface",
      ".dw-terminal__head background --dw-bg-subtle",
      ".dw-terminal__head color --dw-text-secondary",
      ".dw-terminal__dot background --dw-status-idle",
      '.dw-terminal[data-state="live"] .dw-terminal__dot background --dw-status-running',
    ]);
    // No primitive: a primitive is the same in every theme.
    for (const [rule] of rules) {
      expect(rule).not.toMatch(/--dw-(white|ink|lapis|saffron|emerald|rose|violet|indigo)\b/);
    }
  });
});

describe("DOM types (docs/15 DIW-113)", () => {
  it("are in this package's tsconfig, never in tsconfig.base.json", async () => {
    const base = await readFile(new URL("../../../tsconfig.base.json", import.meta.url), "utf8");
    expect(base).not.toMatch(/"dom/i);
    const own = await readFile(new URL("../tsconfig.json", import.meta.url), "utf8");
    expect(own).toMatch(/"dom"/);
  });
});
