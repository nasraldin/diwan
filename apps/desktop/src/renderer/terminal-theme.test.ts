import { type ColorName, colors } from "@diwan/tokens";
import { RunEvent } from "@diwan/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TERMINAL_COLOURS, onThemeChange, terminalTheme, tokenProperty } from "./terminal-theme.js";
import themeSource from "./terminal-theme.ts?raw";
import viewSource from "./terminal-view.tsx?raw";
import { TRANSCRIPT_STYLES, transcript } from "./transcript.js";

type ThemeMode =
  | "light"
  | "dark"
  | "redGreenLight"
  | "redGreenDark"
  | "blueYellowLight"
  | "blueYellowDark"
  | "highContrastLight"
  | "highContrastDark";

/** Every theme the tokens define: a new mode in Figma is checked here without a change. */
const THEMES = Object.entries(colors[TERMINAL_COLOURS.background])
  .filter(([, value]) => typeof value === "string" && value.startsWith("#"))
  .map(([theme]) => theme as ThemeMode);

/** The text contrast WCAG 2.2 asks of body text (1.4.3). */
const AA = 4.5;

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (match === null) throw new Error(`not an opaque colour: ${hex}`);
  return [
    Number.parseInt(match[1] ?? "", 16),
    Number.parseInt(match[2] ?? "", 16),
    Number.parseInt(match[3] ?? "", 16),
  ];
}

/** WCAG relative luminance. */
function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const mix = (over: Rgb, under: Rgb, opacity: number): Rgb =>
  over.map((channel, i) => channel * opacity + (under[i] ?? 0) * (1 - opacity)) as unknown as Rgb;

/** The terminal theme as xterm.js gets it in `theme`, from the token values. */
function themeIn(theme: ThemeMode) {
  const byProperty = new Map(
    (Object.keys(colors) as ColorName[]).map((name) => [tokenProperty(name), colors[name][theme]]),
  );
  return terminalTheme((property) => byProperty.get(property) ?? "");
}

/** The colour xterm.js draws text in after one of the transcript's styles (SGR), on this theme. */
function drawn(style: string, theme: ReturnType<typeof themeIn>): Rgb {
  // eslint-disable-next-line no-control-regex -- the app's own escape sequences.
  const code = style === "" ? "" : (/^\x1b\[(\d+)m$/.exec(style)?.[1] ?? "?");
  const colour = (part: "foreground" | "background" | "cyan" | "green" | "red" | "brightBlack") =>
    rgb(theme[part] ?? "");
  switch (code) {
    case "":
      return colour("foreground");
    case "31":
      return colour("red");
    case "32":
      return colour("green");
    case "36":
      return colour("cyan");
    case "90":
      return colour("brightBlack");
    case "2":
      // Faint: xterm.js draws the text colour at half opacity over the surface.
      return mix(colour("foreground"), colour("background"), 0.5);
    default:
      throw new Error(`a style this test cannot colour: ${JSON.stringify(style)}`);
  }
}

describe("terminal theme (DIW-860)", () => {
  it("covers a light and a dark theme", () => {
    expect(THEMES).toEqual(expect.arrayContaining(["light", "dark"]));
  });

  describe.each(THEMES)("contrast in the %s theme", (name) => {
    const theme = themeIn(name);
    const surface = rgb(theme.background ?? "");

    it.each([["default", ""], ...Object.entries(TRANSCRIPT_STYLES)])(
      `the transcript's %s text has ${String(AA)}:1 on the terminal surface`,
      (_style, sequence) => {
        expect(contrast(drawn(sequence, theme), surface)).toBeGreaterThanOrEqual(AA);
      },
    );
  });

  it("checks every style the transcript writes", () => {
    const at = "2026-11-11T10:00:00.000Z";
    const runId = "00000000-0000-4000-8000-000000000020";
    const event = (type: RunEvent["type"], payload: Record<string, unknown>) =>
      RunEvent.parse({ runId, seq: 1, at, type, payload });
    const lines = transcript(
      [
        event("command", { command: "pnpm test", exitCode: 0 }),
        event("command", { command: "pnpm lint", exitCode: 1 }),
        event("command", { command: "pnpm build", exitCode: null }),
        event("tool_call", { tool: "read", summary: "README.md" }),
        event("error", { message: "failed", retryable: false }),
      ],
      80,
    );
    // eslint-disable-next-line no-control-regex -- the app's own escape sequences.
    const written = new Set(lines.join("").match(/\x1b\[[^m]*m/g));
    written.delete("\x1b[0m");
    expect([...written].sort()).toEqual(Object.values(TRANSCRIPT_STYLES).sort());
  });

  it("names its tokens as the generated CSS does", () => {
    for (const name of Object.values(TERMINAL_COLOURS)) {
      expect(tokenProperty(name)).toBe(colors[name].cssVar);
    }
  });

  it("takes every colour from the theme it is given", () => {
    for (const name of THEMES) {
      const theme = themeIn(name);
      for (const [part, token] of Object.entries(TERMINAL_COLOURS)) {
        expect(theme[part as keyof typeof theme], part).toBe(colors[token][name]);
      }
      // The colours the transcript never writes are the text colour, not xterm.js's own palette.
      for (const part of ["black", "yellow", "blue", "magenta", "white", "brightCyan"] as const) {
        expect(theme[part], part).toBe(colors["text/primary"][name]);
      }
    }
  });

  it("falls back to the text colour for a missing token, never to a fixed value", () => {
    const text = tokenProperty("text/primary");
    const theme = terminalTheme((property) => (property === text ? " #123456 " : ""));
    expect(theme.foreground).toBe("#123456");
    expect(theme.cyan).toBe("#123456");
    expect(theme.green).toBe("#123456");
    expect(theme.red).toBe("#123456");
    expect(theme.brightBlack).toBe("#123456");
    // A surface is never painted in the text colour.
    expect(theme.background).toBeUndefined();
    expect(theme.cursor).toBeUndefined();
    expect(theme.selectionBackground).toBeUndefined();
    expect(terminalTheme(() => "")).toEqual({});
  });

  it("has no fixed colour and no primitive in the terminal view", () => {
    for (const source of [viewSource, themeSource]) {
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      expect(source).not.toMatch(/--ds-(white|ink|lapis|saffron|emerald|rose|violet|indigo)\b/);
    }
  });

  describe("theme changes", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    /** The page's `matchMedia`, `MutationObserver` and root element, as far as the terminal uses them. */
    function page() {
      const media = new Map<string, Set<() => void>>();
      const observed: { target: unknown; options: unknown; changed: () => void }[] = [];
      const root = { tagName: "HTML" };
      vi.stubGlobal("document", { documentElement: root });
      vi.stubGlobal("matchMedia", (query: string) => {
        const listeners = media.get(query) ?? new Set<() => void>();
        media.set(query, listeners);
        return {
          addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
          removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        };
      });
      vi.stubGlobal(
        "MutationObserver",
        class {
          readonly #changed: () => void;
          constructor(changed: () => void) {
            this.#changed = changed;
          }
          observe(target: unknown, options: unknown): void {
            observed.push({ target, options, changed: this.#changed });
          }
          disconnect(): void {
            observed.length = 0;
          }
        },
      );
      return { media, observed, root };
    }

    it("are reported for the OS appearance, the OS contrast and the root element's attributes", () => {
      const { media, observed, root } = page();
      const changed = vi.fn();
      onThemeChange(changed);
      expect([...media.keys()]).toEqual([
        "(prefers-color-scheme: dark)",
        "(prefers-contrast: more)",
      ]);
      for (const listeners of media.values()) for (const listener of listeners) listener();
      expect(changed).toHaveBeenCalledTimes(2);
      // `data-theme`, an accent or an inline token: any attribute of the root.
      expect(observed).toEqual([
        { target: root, options: { attributes: true }, changed: expect.any(Function) as unknown },
      ]);
      observed[0]?.changed();
      expect(changed).toHaveBeenCalledTimes(3);
    });

    it("stop being reported once the terminal is gone", () => {
      const { media, observed } = page();
      const stop = onThemeChange(vi.fn());
      stop();
      expect([...media.values()].map((listeners) => listeners.size)).toEqual([0, 0]);
      expect(observed).toEqual([]);
    });
  });
});
