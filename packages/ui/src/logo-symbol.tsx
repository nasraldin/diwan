import { cx } from "./cx.js";

const colorSymbol = new URL("../../../brand/svg/diwan-symbol-color.svg", import.meta.url).href;
const smallSymbol = new URL("../../../brand/svg/diwan-symbol-small.svg", import.meta.url).href;

export interface LogoSymbolProps {
  variant?: "Color" | "Small";
  size?: number;
  /** Accessible name. Omit for a decorative symbol beside a visible name. */
  label?: string;
  className?: string;
}

/** The production Bloom from the Design System, sized for its placement. */
export function LogoSymbol({
  size = 28,
  variant = size <= 32 ? "Small" : "Color",
  label,
  className,
}: Readonly<LogoSymbolProps>): React.JSX.Element {
  const small = variant === "Small";
  return (
    <img
      className={cx("dw-logo-symbol", className)}
      data-variant={small ? "small" : "color"}
      src={small ? smallSymbol : colorSymbol}
      width={size}
      height={size}
      alt={label ?? ""}
      aria-hidden={label === undefined ? true : undefined}
    />
  );
}
