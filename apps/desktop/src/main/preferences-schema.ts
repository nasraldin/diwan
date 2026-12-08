import { Locale } from "@diwan/contracts";
import type { CodeFont, TerminalFont, UiArFont, UiEnFont } from "@diwan/tokens";
import { z } from "zod";

/**
 * What this Mac remembers for the window, in `preferences.json` in the data folder. The UI
 * language is chosen per device (docs/04 Device.locale), so it lives here, and the window needs
 * it before anyone signs in. No secrets. Plain module: the renderer imports its type.
 */
/**
 * Where this Mac's Diwan runs (first run A2): the embedded control plane, or a server the owner
 * runs (its URL after the transport check). Null until A2 is answered.
 */
export const Connection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("this_mac") }),
  z.object({ kind: z.literal("server"), url: z.url({ protocol: /^https?$/ }) }),
]);
export type Connection = z.infer<typeof Connection>;

/** How the owner prefers to set up: talking with Diwan, or forms (S12 layout switch). */
export const FlowLayout = z.enum(["conversation", "step-by-step"]);
export type FlowLayout = z.infer<typeof FlowLayout>;

/**
 * How far first run got on this Mac, for resuming after a quit (docs/17 §4 Resuming): whether
 * the recovery codes were confirmed saved and whether Touch ID was added or skipped, for the
 * owner of `place` ("this_mac" or the server URL). Null once first run is done or never begun.
 */
export const FirstRunProgress = z.object({
  place: z.string().min(1),
  codesSaved: z.boolean(),
  touchIdDecided: z.boolean(),
  /**
   * The owner creation was sent but its success not yet recorded (R4-3): the owner may be this
   * Mac's. A resume treats it like "created here" (sign in, codes never confirmed → new ones).
   */
  creating: z.boolean().default(false),
});
export type FirstRunProgress = z.infer<typeof FirstRunProgress>;

/** Per-device desktop appearance & workspace UI preferences (stored locally on this machine). */
export const ThemePreference = z.enum(["system", "light", "dark"]);
export type ThemePreference = z.infer<typeof ThemePreference>;

export const AccentPreference = z.enum(["iris", "teal", "leaf", "sunflower", "rose", "plum"]);
export type AccentPreference = z.infer<typeof AccentPreference>;

export const ColorVisionPreference = z.enum(["none", "red-green", "blue-yellow"]);
export type ColorVisionPreference = z.infer<typeof ColorVisionPreference>;

export const BackdropPreference = z.enum(["motion", "glow", "wallpaper", "image", "plain"]);
export type BackdropPreference = z.infer<typeof BackdropPreference>;

export const ToolbarLabelsPreference = z.enum(["icon-and-text", "icon-only"]);
export type ToolbarLabelsPreference = z.infer<typeof ToolbarLabelsPreference>;

/** The assistant's character. The default is Robot; the Ask control uses this character's name. */
export const AssistantCharacter = z.enum([
  "robot",
  "smilingRobot",
  "monkey",
  "donkey",
  "omar",
  "mariam",
  "talin",
]);
export type AssistantCharacter = z.infer<typeof AssistantCharacter>;

// Kept inline because `@diwan/tokens` is a devDependency (bundled into the renderer by Vite,
// not packaged into the main process's `app.asar`); `preferences.test.ts` asserts exact parity.
const UI_EN_FONTS = [
  "readex-pro",
  "google-sans",
  "google-sans-flex",
  "roboto",
  "open-sans",
  "inter",
  "arimo",
  "noto-sans",
  "raleway",
  "rubik",
] as const satisfies readonly UiEnFont[];

const UI_AR_FONTS = [
  "readex-pro",
  "google-sans",
  "rubik",
  "tajawal",
  "noto-sans-arabic",
  "zain",
] as const satisfies readonly UiArFont[];

const CODE_FONTS = [
  "ibm-plex-mono",
  "jetbrains-mono",
  "source-code-pro",
] as const satisfies readonly CodeFont[];

const TERMINAL_FONTS = [
  "blexmono",
  "annotation-mono",
  "adwaita-mono",
  "caskaydia-cove",
  "caskaydia-mono",
  "code-new-roman",
  "comic-shanns-mono",
  "daddy-time-mono",
  "fira-code",
  "meslo-lgs",
  "sauce-code-pro",
] as const satisfies readonly TerminalFont[];

export const UiEnFontPreference = z.enum(UI_EN_FONTS);
export type UiEnFontPreference = z.infer<typeof UiEnFontPreference>;

export const UiArFontPreference = z.enum(UI_AR_FONTS);
export type UiArFontPreference = z.infer<typeof UiArFontPreference>;

export const CodeFontPreference = z.enum(CODE_FONTS);
export type CodeFontPreference = z.infer<typeof CodeFontPreference>;

export const TerminalFontPreference = z.enum(TERMINAL_FONTS);
export type TerminalFontPreference = z.infer<typeof TerminalFontPreference>;

export const UiPreferences = z.object({
  theme: ThemePreference.default("system"),
  accent: AccentPreference.default("iris"),
  colorVision: ColorVisionPreference.default("none"),
  highContrast: z.boolean().default(false),
  backdrop: BackdropPreference.default("glow"),
  backdropImage: z.string().nullable().default(null),
  toolbarLabels: ToolbarLabelsPreference.default("icon-and-text"),
  character: AssistantCharacter.default("robot"),
  terminalFontSize: z.number().int().min(10).max(24).default(13),
  fontUiEn: UiEnFontPreference.default("readex-pro"),
  fontUiAr: UiArFontPreference.default("readex-pro"),
  fontCode: CodeFontPreference.default("ibm-plex-mono"),
  fontTerminal: TerminalFontPreference.default("caskaydia-cove"),
});
export type UiPreferences = z.infer<typeof UiPreferences>;

/**
 * Partial update payload for `setUiPreferences`.
 * Defined without `.default(...)` because in Zod 4 `.partial()` on a schema with defaults still
 * fills omitted keys with defaults, which would reset untouched preferences on every patch.
 */
export const UiPreferencesPatch = z
  .object({
    theme: ThemePreference,
    accent: AccentPreference,
    colorVision: ColorVisionPreference,
    highContrast: z.boolean(),
    backdrop: BackdropPreference,
    backdropImage: z.string().nullable(),
    toolbarLabels: ToolbarLabelsPreference,
    character: AssistantCharacter,
    terminalFontSize: z.number().int().min(10).max(24),
    fontUiEn: UiEnFontPreference,
    fontUiAr: UiArFontPreference,
    fontCode: CodeFontPreference,
    fontTerminal: TerminalFontPreference,
  })
  .partial();

/** Partial update payload accepted under `exactOptionalPropertyTypes`. */
export type UiPreferencesPatch = {
  [K in keyof UiPreferences]?: UiPreferences[K] | undefined;
};

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: "system",
  accent: "iris",
  colorVision: "none",
  highContrast: false,
  backdrop: "glow",
  backdropImage: null,
  toolbarLabels: "icon-and-text",
  character: "robot",
  terminalFontSize: 13,
  fontUiEn: "readex-pro",
  fontUiAr: "readex-pro",
  fontCode: "ibm-plex-mono",
  fontTerminal: "caskaydia-cove",
};

export const Preferences = z.object({
  version: z.literal(1),
  locale: Locale,
  connection: Connection.nullable().default(null),
  layout: FlowLayout.default("conversation"),
  firstRun: FirstRunProgress.nullable().default(null),
  ui: UiPreferences.optional(),
});
export type Preferences = z.infer<typeof Preferences>;
