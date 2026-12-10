import type { AccentName, ColorVisionMode, Theme } from "@diwan/tokens";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import { WindowBackdrop, type BackdropKind } from "./window-backdrop.js";

export interface ThemeCardProps {
  label: string;
  sampleText: string;
  theme?: Theme;
  colorVision?: ColorVisionMode;
  highContrast?: boolean;
  accent?: AccentName;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

/**
 * *Theme Card* (library 337:42430): 168 × 96 live token miniature showing sample letters,
 * status dots and active accent bar inside the selected theme / accessibility mode.
 */
export function ThemeCard({
  label,
  sampleText,
  theme = "light",
  colorVision = "none",
  highContrast = false,
  accent,
  selected,
  onSelect,
  className,
}: Readonly<ThemeCardProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-theme-card", className)}
      aria-pressed={selected}
      data-selected={selected ? "true" : undefined}
      onClick={onSelect}
    >
      <span
        className="dw-theme-card__preview"
        data-theme={theme}
        data-color-vision={colorVision === "none" ? undefined : colorVision}
        data-contrast={highContrast ? "high" : undefined}
        data-accent={accent}
        aria-hidden="true"
      >
        <span className="dw-theme-card__sample">{sampleText}</span>
        <span className="dw-theme-card__dots">
          <span className="dw-theme-card__dot" data-dot="running" />
          <span className="dw-theme-card__dot" data-dot="done" />
          <span className="dw-theme-card__dot" data-dot="needs-you" />
          <span className="dw-theme-card__dot" data-dot="review" />
          <span className="dw-theme-card__dot" data-dot="failed" />
        </span>
        <span className="dw-theme-card__accent" />
      </span>
      <span className="dw-theme-card__label">{label}</span>
    </button>
  );
}

export interface AccentSwatchProps {
  accent: AccentName;
  label: string;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

/** *Accent Swatch* (library 337:42439): 36 px circle swatch bound to Accent mode. */
export function AccentSwatch({
  accent,
  label,
  selected,
  onSelect,
  className,
}: Readonly<AccentSwatchProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-accent-swatch", className)}
      data-accent={accent}
      data-selected={selected ? "true" : undefined}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="dw-accent-swatch__circle" aria-hidden="true" />
      <span className="dw-accent-swatch__label">{label}</span>
    </button>
  );
}

export interface BackdropCardProps {
  kind: BackdropKind | "browse";
  label: string;
  selected?: boolean;
  imageUrl?: string | undefined;
  onSelect: () => void;
  className?: string;
}

/** *Backdrop Card* (library 610:2193): 168 × 96 backdrop preset card or Browse trigger. */
export function BackdropCard({
  kind,
  label,
  selected = false,
  imageUrl,
  onSelect,
  className,
}: Readonly<BackdropCardProps>): React.JSX.Element {
  return (
    <button
      type="button"
      className={cx("dw-backdrop-card", className)}
      data-kind={kind}
      data-selected={selected ? "true" : undefined}
      aria-pressed={kind === "browse" ? undefined : selected}
      onClick={onSelect}
    >
      <span className="dw-backdrop-card__preview" aria-hidden="true">
        {kind === "browse" ? (
          <Icon name="Folder" size={20} />
        ) : (
          <WindowBackdrop kind={kind} imageUrl={imageUrl} />
        )}
      </span>
      <span className="dw-backdrop-card__label">{label}</span>
    </button>
  );
}
