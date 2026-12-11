import { cx } from "./cx.js";
import { LogoSymbol } from "./logo-symbol.js";

const wordmarkUrls = {
  "en-auto": new URL("../../../brand/svg/diwan-wordmark-en-auto.svg", import.meta.url).href,
  "en-ink": new URL("../../../brand/svg/diwan-wordmark-en-ink.svg", import.meta.url).href,
  "en-white": new URL("../../../brand/svg/diwan-wordmark-en-white.svg", import.meta.url).href,
  "en-off-white": new URL("../../../brand/svg/diwan-wordmark-en-off-white.svg", import.meta.url)
    .href,
  "ar-auto": new URL("../../../brand/svg/diwan-wordmark-ar-auto.svg", import.meta.url).href,
  "ar-ink": new URL("../../../brand/svg/diwan-wordmark-ar-ink.svg", import.meta.url).href,
  "ar-white": new URL("../../../brand/svg/diwan-wordmark-ar-white.svg", import.meta.url).href,
  "ar-off-white": new URL("../../../brand/svg/diwan-wordmark-ar-off-white.svg", import.meta.url)
    .href,
} as const;

const lockupUrls = {
  "en-on-light": new URL("../../../brand/svg/diwan-lockup-en-on-light.svg", import.meta.url).href,
  "en-on-dark": new URL("../../../brand/svg/diwan-lockup-en-on-dark.svg", import.meta.url).href,
  "en-mono-ink": new URL("../../../brand/svg/diwan-lockup-en-mono-ink.svg", import.meta.url).href,
  "en-mono-white": new URL("../../../brand/svg/diwan-lockup-en-mono-white.svg", import.meta.url)
    .href,
  "ar-on-light": new URL("../../../brand/svg/diwan-lockup-ar-on-light.svg", import.meta.url).href,
  "ar-on-dark": new URL("../../../brand/svg/diwan-lockup-ar-on-dark.svg", import.meta.url).href,
  "ar-mono-ink": new URL("../../../brand/svg/diwan-lockup-ar-mono-ink.svg", import.meta.url).href,
  "ar-mono-white": new URL("../../../brand/svg/diwan-lockup-ar-mono-white.svg", import.meta.url)
    .href,
} as const;

const desktopPlatformUrls = {
  "en-inline": new URL("../../../brand/svg/diwan-platform-desktop-inline-en.svg", import.meta.url)
    .href,
  "ar-inline": new URL("../../../brand/svg/diwan-platform-desktop-inline-ar.svg", import.meta.url)
    .href,
  "en-stacked": new URL("../../../brand/svg/diwan-platform-desktop-stacked-en.svg", import.meta.url)
    .href,
  "ar-stacked": new URL("../../../brand/svg/diwan-platform-desktop-stacked-ar.svg", import.meta.url)
    .href,
} as const;

/** The width and height of each wordmark drawing (its 72 grid). */
const WORDMARK_SIZE = { en: [195, 72], ar: [176, 72] } as const;

export interface LogoWordmarkProps {
  language?: "en" | "ar";
  /** Figma `Tone`: Auto follows Light/Dark (the text colour); the others are fixed brand tones. */
  tone?: "auto" | "ink" | "white" | "off-white";
  height?: number;
  label?: string;
  className?: string;
}

/**
 * *Logo/Wordmark* (894:834): the product name in the wordmark style. Tone Auto paints the drawing
 * in the current text colour, so it follows the theme like Figma's live text.
 */
export function LogoWordmark({
  language = "en",
  tone = "auto",
  height = 20,
  label,
  className,
}: Readonly<LogoWordmarkProps>): React.JSX.Element {
  const a11y = label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label };
  if (tone === "auto") {
    const [width, gridHeight] = WORDMARK_SIZE[language];
    const asset = wordmarkUrls[`${language}-auto`];
    return (
      <span
        className={cx("dw-logo-wordmark", className)}
        data-tone="auto"
        style={
          {
            "--dw-wordmark": `url("${asset}")`,
            blockSize: height,
            inlineSize: (height * width) / gridHeight,
          } as React.CSSProperties
        }
        {...a11y}
      />
    );
  }
  return (
    <img
      className={cx("dw-logo-wordmark", className)}
      src={wordmarkUrls[`${language}-${tone}`]}
      height={height}
      alt={label ?? ""}
      aria-hidden={label === undefined ? true : undefined}
    />
  );
}

export interface LogoLockupProps {
  language?: "en" | "ar";
  appearance?: "on-light" | "on-dark" | "mono-ink" | "mono-white";
  height?: number;
  label?: string;
  className?: string;
}

export function LogoLockup({
  language = "en",
  appearance = "on-light",
  height = 28,
  label,
  className,
}: Readonly<LogoLockupProps>): React.JSX.Element {
  return (
    <img
      className={cx("dw-logo-lockup", className)}
      src={lockupUrls[`${language}-${appearance}`]}
      height={height}
      alt={label ?? ""}
      aria-hidden={label === undefined ? true : undefined}
    />
  );
}

export interface LogoPlatformProps {
  language?: "en" | "ar";
  layout?: "inline" | "stacked";
  height?: number;
  label?: string;
  className?: string;
}

export function LogoPlatform({
  language = "en",
  layout = "inline",
  height = 36,
  label,
  className,
}: Readonly<LogoPlatformProps>): React.JSX.Element {
  return (
    <img
      className={cx("dw-logo-platform", className)}
      src={desktopPlatformUrls[`${language}-${layout}`]}
      height={height}
      alt={label ?? ""}
      aria-hidden={label === undefined ? true : undefined}
    />
  );
}

export type BrandMarkKind = "claude" | "codex" | "gemini" | "opencode" | "antigravity" | "system";

export interface BrandMarkProps {
  kind: BrandMarkKind;
  size?: number;
  className?: string;
}

/**
 * Clean geometric/brand marks matching Figma `Brand/*` tiles for providers and runners.
 * Decorative: the enclosing badge/chip announces the provider or agent name.
 */
export function BrandMark({
  kind,
  size = 14,
  className,
}: Readonly<BrandMarkProps>): React.JSX.Element {
  if (kind === "system" || kind === "antigravity") {
    return (
      <LogoSymbol size={size} variant="Small" {...(className !== undefined ? { className } : {})} />
    );
  }
  if (kind === "claude") {
    return (
      <svg
        className={cx("dw-brand-mark dw-brand-mark--claude", className)}
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 2.5V6.2M10 13.8V17.5M2.5 10H6.2M13.8 10H17.5M4.7 4.7L7.3 7.3M12.7 12.7L15.3 15.3M15.3 4.7L12.7 7.3M7.3 12.7L4.7 15.3M6.2 3.2L8.4 7M11.6 13L13.8 16.8M3.2 13.8L7 11.6M13 8.4L16.8 6.2"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === "codex") {
    return (
      <svg
        className={cx("dw-brand-mark dw-brand-mark--codex", className)}
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M6.8 8.2L9.4 10L6.8 11.8M10.5 12H13.3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === "gemini") {
    return (
      <svg
        className={cx("dw-brand-mark dw-brand-mark--gemini", className)}
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M10 2.2C10.4 6.7 13.3 9.6 17.8 10C13.3 10.4 10.4 13.3 10 17.8C9.6 13.3 6.7 10.4 2.2 10C6.7 9.6 9.6 6.7 10 2.2Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg
      className={cx("dw-brand-mark dw-brand-mark--opencode", className)}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="13" height="13" rx="4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M7.5 10H12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
