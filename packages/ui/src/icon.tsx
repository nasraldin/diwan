import type { SVGProps } from "react";

import { ICONS, type IconName } from "./icons.js";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children" | "name"> {
  /** The Figma icon, e.g. `Home` for *Icon/Home*. */
  name: IconName;
  /** Rendered size in px; the glyph scales with its stroke, as Figma instances do. Default 20. */
  size?: number;
}

/**
 * *Icon/…* from the Figma library. Decorative by default (`aria-hidden`); its colour is
 * `currentColor`, so the parent sets an `icon/*` token.
 */
export function Icon({ name, size = 20, ...rest }: Readonly<IconProps>): React.JSX.Element {
  const glyph = ICONS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path
        d={glyph.d}
        stroke="currentColor"
        strokeWidth={glyph.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
