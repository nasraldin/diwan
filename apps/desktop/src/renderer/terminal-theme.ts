import type { ColorName } from "@diwan/tokens";
import type { ITheme } from "@xterm/xterm";

/** A colour of the xterm.js theme. */
type Part = Exclude<keyof ITheme, "extendedAnsi">;

/**
 * The terminal's colours, each a theme token (library Terminal part `86:1064`): the surface, the
 * text, and the styles the transcript writes. The header, border and dot are CSS in `@diwan/ui`.
 */
export const TERMINAL_COLOURS = {
  background: "bg/surface",
  foreground: "text/primary",
  /** Command lines. */
  cyan: "text/accent",
  /** Passes. */
  green: "text/success",
  /** Failures. */
  red: "text/danger",
  /** Quiet lines (tool calls). */
  brightBlack: "text/secondary",
  /** The terminal is read-only: its cursor is not shown. */
  cursor: "bg/surface",
  selectionBackground: "bg/muted",
} as const satisfies Partial<Record<Part, ColorName>>;

/** Every other colour a terminal has. The transcript writes none of them; they take the text colour. */
const UNUSED = [
  "black",
  "yellow",
  "blue",
  "magenta",
  "white",
  "brightRed",
  "brightGreen",
  "brightYellow",
  "brightBlue",
  "brightMagenta",
  "brightCyan",
  "brightWhite",
] as const satisfies readonly Part[];

/** Parts of the terminal that text is drawn on; a missing one is left to xterm.js, never painted in the text colour. */
const SURFACES: ReadonlySet<Part> = new Set<Part>(["background", "cursor", "selectionBackground"]);

/** A colour token's CSS custom property: `bg/surface` is `--ds-bg-surface`. */
export function tokenProperty(name: ColorName): string {
  return `--ds-${name.replaceAll("/", "-")}`;
}

/**
 * The xterm.js theme for the app theme in force. `value` reads a custom property as the page
 * resolves it now (xterm.js cannot read CSS variables itself). A token with no value falls back to
 * the text colour, never to a fixed one.
 */
export function terminalTheme(value: (property: string) => string): ITheme {
  const read = (name: ColorName): string | undefined => {
    const colour = value(tokenProperty(name)).trim();
    return colour === "" ? undefined : colour;
  };
  const text = read(TERMINAL_COLOURS.foreground);
  const theme: ITheme = {};
  for (const [part, name] of Object.entries(TERMINAL_COLOURS) as [Part, ColorName][]) {
    const colour = read(name) ?? (SURFACES.has(part) ? undefined : text);
    if (colour !== undefined) theme[part] = colour;
  }
  if (text !== undefined) for (const part of UNUSED) theme[part] = text;
  return theme;
}

/**
 * Calls `changed` whenever the app theme may have changed: the OS appearance or contrast setting,
 * or an attribute of the root element (`data-theme`, an accent, an inline token; docs/13).
 * Returns the function that stops listening.
 */
export function onThemeChange(changed: () => void): () => void {
  const queries = ["(prefers-color-scheme: dark)", "(prefers-contrast: more)"].map((query) =>
    matchMedia(query),
  );
  for (const query of queries) query.addEventListener("change", changed);
  const root = new MutationObserver(changed);
  root.observe(document.documentElement, { attributes: true });
  return () => {
    for (const query of queries) query.removeEventListener("change", changed);
    root.disconnect();
  };
}
