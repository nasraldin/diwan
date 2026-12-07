import { cx } from "./cx.js";

export type BackdropKind = "glow" | "wallpaper" | "image" | "plain";

export interface WindowBackdropProps {
  kind?: BackdropKind;
  /** File URL / object URL used when `kind === "image"`. Falls back to wave tint under scrim. */
  imageUrl?: string | undefined;
  className?: string;
}

/**
 * *Window Backdrop* (library 599:4622): token-driven background behind every desktop window
 * and theme preview. Mirrors horizontally in RTL automatically via CSS `:dir(rtl)`.
 */
export function WindowBackdrop({
  kind = "glow",
  imageUrl,
  className,
}: Readonly<WindowBackdropProps>): React.JSX.Element {
  return (
    <div className={cx("dw-backdrop", className)} data-kind={kind} aria-hidden="true">
      {kind === "glow" && (
        <div className="dw-backdrop__art dw-backdrop__glow">
          <span className="dw-backdrop__petal dw-backdrop__petal--iris" />
          <span className="dw-backdrop__petal dw-backdrop__petal--teal" />
          <span className="dw-backdrop__petal dw-backdrop__petal--rose" />
        </div>
      )}
      {kind === "wallpaper" && (
        <div className="dw-backdrop__art dw-backdrop__wallpaper">
          <div className="dw-backdrop__base" />
          <span className="dw-backdrop__wave-glow dw-backdrop__wave-glow--1" />
          <span className="dw-backdrop__wave-glow dw-backdrop__wave-glow--2" />
          <span className="dw-backdrop__ring dw-backdrop__ring--1" />
          <span className="dw-backdrop__ring dw-backdrop__ring--2" />
          <span className="dw-backdrop__ring dw-backdrop__ring--3" />
          <span className="dw-backdrop__ring dw-backdrop__ring--4" />
          <span className="dw-backdrop__ring dw-backdrop__ring--5" />
          <svg className="dw-backdrop__waves" viewBox="0 0 1440 900" preserveAspectRatio="none">
            <defs>
              <linearGradient id="dw-wave-1" x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor="var(--ds-wallpaper-wave-1-start)" />
                <stop offset="50%" stopColor="var(--ds-wallpaper-wave-1-mid)" />
                <stop offset="100%" stopColor="var(--ds-wallpaper-wave-1-end)" />
              </linearGradient>
              <linearGradient id="dw-wave-2" x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor="var(--ds-wallpaper-wave-2-start)" />
                <stop offset="50%" stopColor="var(--ds-wallpaper-wave-2-mid)" />
                <stop offset="100%" stopColor="var(--ds-wallpaper-wave-2-end)" />
              </linearGradient>
              <linearGradient id="dw-wave-3" x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor="var(--ds-wallpaper-wave-3-start)" />
                <stop offset="50%" stopColor="var(--ds-wallpaper-wave-3-mid)" />
                <stop offset="100%" stopColor="var(--ds-wallpaper-wave-3-end)" />
              </linearGradient>
            </defs>
            <path
              d="M -60 440 C 260 220, 620 560, 1020 340 C 1220 230, 1380 280, 1520 360 L 1520 920 L -60 920 Z"
              fill="url(#dw-wave-1)"
            />
            <path
              d="M -60 540 C 310 380, 660 660, 1080 460 C 1260 375, 1400 420, 1520 490 L 1520 920 L -60 920 Z"
              fill="url(#dw-wave-2)"
            />
            <path
              d="M -60 665 C 290 540, 690 770, 1120 620 C 1300 560, 1410 590, 1520 635 L 1520 920 L -60 920 Z"
              fill="url(#dw-wave-3)"
            />
            <path
              d="M -60 540 C 310 380, 660 660, 1080 460 C 1260 375, 1400 420, 1520 490"
              fill="none"
              stroke="var(--ds-wallpaper-edge-1)"
              strokeWidth="1.5"
            />
            <path
              d="M -60 665 C 290 540, 690 770, 1120 620 C 1300 560, 1410 590, 1520 635"
              fill="none"
              stroke="var(--ds-wallpaper-edge-2)"
              strokeWidth="1.25"
            />
          </svg>
        </div>
      )}
      {kind === "image" && (
        <div className="dw-backdrop__art dw-backdrop__image">
          {imageUrl ? (
            <img className="dw-backdrop__photo" src={imageUrl} alt="" />
          ) : (
            <div className="dw-backdrop__image-fallback" />
          )}
          <div className="dw-backdrop__scrim" />
        </div>
      )}
    </div>
  );
}
