import { useId } from "react";

import { cx } from "./cx.js";

export interface LogoSymbolProps {
  /**
   * Figma `Style`: Color for 48 px and up (ribbon fold and eye glow), Small for 16–32 px (one
   * gradient, no fold or glow).
   */
  variant?: "Color" | "Small";
  /** Rendered size in px. Default 28. */
  size?: number;
  /** Accessible name. Without it the symbol is decorative (`aria-hidden`). */
  label?: string;
  className?: string;
}

/**
 * *Logo/Symbol* (library 27:28). The brand artwork is not tokenised: its gradients and the eye
 * colour (#007EC7) are the brand's own. Color is the same artwork as
 * `apps/desktop/src/renderer/assets/logo-symbol-96.svg`; Small is the library's 27:15.
 */
export function LogoSymbol({
  variant = "Color",
  size = 28,
  label,
  className,
}: LogoSymbolProps): React.JSX.Element {
  // SVG ids are document-global: give each instance its own.
  const id = useId().replaceAll(":", "");
  const a11y =
    label === undefined
      ? ({ "aria-hidden": true, focusable: false } as const)
      : ({ role: "img", "aria-label": label } as const);
  return variant === "Small" ? (
    <svg
      className={cx("dw-logo-symbol", className)}
      data-variant="small"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      {...a11y}
    >
      <path
        d="M68 71C68 65.6667 70.6667 63 76 63H253C360 63 443 148 443 256C443 364 360 448 253 448H79C73 448 70 445 70 439V395L146 321H268C315 321 353 286 353 244C353 202 315 166 268 166H163C151 166 145 172 145 184V303L68 380V71Z"
        fill={`url(#${id}-g)`}
      />
      <path
        d="M223 226C223 218.82 217.18 213 210 213C202.82 213 197 218.82 197 226V258C197 265.18 202.82 271 210 271C217.18 271 223 265.18 223 258V226Z"
        fill="#007EC7"
      />
      <path
        d="M298 226C298 218.82 292.18 213 285 213C277.82 213 272 218.82 272 226V258C272 265.18 277.82 271 285 271C292.18 271 298 265.18 298 258V226Z"
        fill="#007EC7"
      />
      <defs>
        <linearGradient
          id={`${id}-g`}
          x1="73"
          y1="66.75"
          x2="442.815"
          y2="333.971"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#B36BF5" />
          <stop offset="0.4" stopColor="#6A7DF6" />
          <stop offset="0.65" stopColor="#2FC8F0" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
    </svg>
  ) : (
    <svg
      className={cx("dw-logo-symbol", className)}
      data-variant="color"
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      {...a11y}
    >
      <path
        d="M12.75 13.3125C12.75 12.3125 13.25 11.8125 14.25 11.8125H47.4375C67.5 11.8125 83.0625 27.75 83.0625 48C83.0625 68.25 67.5 84 47.4375 84H14.8125C13.6875 84 13.125 83.4375 13.125 82.3125V74.0625L27.375 60.1875H50.25C59.0625 60.1875 66.1875 53.625 66.1875 45.75C66.1875 37.875 59.0625 31.125 50.25 31.125H30.5625C28.3125 31.125 27.1875 32.25 27.1875 34.5V56.8125L12.75 71.25V13.3125Z"
        fill={`url(#${id}-fold)`}
      />
      <path
        d="M12.75 69.5625V13.3125C12.75 12.3125 13.25 11.8125 14.25 11.8125H47.4375C67.5 11.8125 83.0625 27.75 83.0625 48C81.1875 35.8125 68.0625 28.5 48.375 28.5C36.1875 28.5 27.1875 28.875 22.125 33C17.0625 37.125 13.6875 49.875 12.75 69.5625Z"
        fill={`url(#${id}-top)`}
      />
      <path
        d="M13.125 74.0625L27.375 60.1875H50.25C60.5625 61.125 71.8125 60.1875 82.05 56.775C78.3094 72.6206 64.4906 84 47.4375 84H14.8125C13.6875 84 13.125 83.4375 13.125 82.3125V74.0625Z"
        fill={`url(#${id}-bottom)`}
      />
      <g filter={`url(#${id}-glow-l)`}>
        <path
          d="M41.8125 42.375C41.8125 41.0288 40.7212 39.9375 39.375 39.9375C38.0288 39.9375 36.9375 41.0288 36.9375 42.375V48.375C36.9375 49.7212 38.0288 50.8125 39.375 50.8125C40.7212 50.8125 41.8125 49.7212 41.8125 48.375V42.375Z"
          fill="#007EC7"
        />
      </g>
      <g filter={`url(#${id}-glow-r)`}>
        <path
          d="M55.875 42.375C55.875 41.0288 54.7837 39.9375 53.4375 39.9375C52.0913 39.9375 51 41.0288 51 42.375V48.375C51 49.7212 52.0913 50.8125 53.4375 50.8125C54.7837 50.8125 55.875 49.7212 55.875 48.375V42.375Z"
          fill="#007EC7"
        />
      </g>
      <defs>
        <EyeGlow id={`${id}-glow-l`} x="33.5625" />
        <EyeGlow id={`${id}-glow-r`} x="47.625" />
        <linearGradient
          id={`${id}-fold`}
          x1="26.8125"
          y1="31.125"
          x2="77.4375"
          y2="74.25"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#4C38E3" />
          <stop offset="1" stopColor="#233FD0" />
        </linearGradient>
        <linearGradient
          id={`${id}-top`}
          x1="13.6875"
          y1="12.375"
          x2="71.8125"
          y2="64.875"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#B36BF5" />
          <stop offset="0.4" stopColor="#6A7DF6" />
          <stop offset="0.65" stopColor="#2FC8F0" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient
          id={`${id}-bottom`}
          x1="14.625"
          y1="79.875"
          x2="82.125"
          y2="74.25"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#3C6EF3" />
          <stop offset="0.38" stopColor="#27CDF1" />
          <stop offset="0.7" stopColor="#3F7BF2" />
          <stop offset="1" stopColor="#4B47E6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** *Brand/Eye glow*: drop shadow 0 0 18 (at 512) rgba(34,211,238,.75), exported from Figma. */
function EyeGlow({ id, x }: Readonly<{ id: string; x: string }>): React.JSX.Element {
  return (
    <filter
      id={id}
      x={x}
      y="36.5625"
      width="11.625"
      height="17.625"
      filterUnits="userSpaceOnUse"
      colorInterpolationFilters="sRGB"
    >
      <feFlood floodOpacity="0" result="BackgroundImageFix" />
      <feColorMatrix
        in="SourceAlpha"
        type="matrix"
        values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
        result="hardAlpha"
      />
      <feOffset />
      <feGaussianBlur stdDeviation="1.6875" />
      <feComposite in2="hardAlpha" operator="out" />
      <feColorMatrix
        type="matrix"
        values="0 0 0 0 0.133 0 0 0 0 0.827 0 0 0 0 0.933 0 0 0 0.75 0"
      />
      <feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow" />
      <feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow" result="shape" />
    </filter>
  );
}
