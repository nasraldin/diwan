/** The sidebar as the window draws it (docs/12 §5.1). */
export type SidebarMode = "expanded" | "collapsed";

/**
 * Sizes behind the window controls' position, in px. The main process cannot load the token
 * package, so the layout values repeat `layout/*` from `@diwan/tokens`; a test keeps them equal.
 */
export const WINDOW_BUTTONS = {
  /**
   * The three macOS traffic lights as Electron paints them, including the trailing gap after the
   * green button. Newer macOS builds are wider than the classic 52 px estimate; under-counting
   * leaves the green button flush against the collapsed rail's trailing edge.
   */
  width: 60,
  /** From the top of the window. */
  top: 24,
  /** Expanded: from the window's start edge, as in the Figma frames. */
  expandedInset: 24,
  /** `layout/window-inset`: the sidebar's distance from the window's edge. */
  windowInset: 8,
  /** `layout/sidebar-collapsed`: the rail's width. */
  railWidth: 72,
} as const;

/**
 * The controls' distance from the window's start edge. Expanded, they keep the 24 px corner
 * inset. Collapsed, they are centred over the rail: 8 + (72 − 60) / 2 = 14.
 */
export function windowButtonInset(mode: SidebarMode): number {
  if (mode === "expanded") return WINDOW_BUTTONS.expandedInset;
  return WINDOW_BUTTONS.windowInset + (WINDOW_BUTTONS.railWidth - WINDOW_BUTTONS.width) / 2;
}

/**
 * Where the window controls go (docs/12 §5.1): inside the sidebar on the start side, top-left
 * in English and top-right in Arabic, where the same inset is measured from the right edge.
 */
export function windowButtonPosition(input: {
  mode: SidebarMode;
  locale: "en" | "ar";
  /** The window's content width in px. */
  contentWidth: number;
}): { x: number; y: number } {
  const inset = windowButtonInset(input.mode);
  const x = input.locale === "ar" ? input.contentWidth - inset - WINDOW_BUTTONS.width : inset;
  return { x, y: WINDOW_BUTTONS.top };
}
