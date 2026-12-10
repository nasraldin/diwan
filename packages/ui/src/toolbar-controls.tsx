import { cx } from "./cx.js";
import { GlassIconButton, type GlassIconButtonProps } from "./glass-icon-button.js";
import { type FlowLayout, LayoutSwitch } from "./layout-switch.js";
import { type LocaleOption, LocaleMenu } from "./locale-menu.js";

export interface ToolbarControlsProps {
  /** When omitted, the Layout Switch is hidden (e.g. Skip setup, where layout does not apply). */
  layout?: FlowLayout;
  onLayoutChange?: (value: FlowLayout) => void;
  /** Accessible name of the Layout Switch (e.g. “Layout”). */
  layoutLabel?: string;
  conversationLabel?: string;
  stepByStepLabel?: string;
  language: "en" | "ar";
  /** The languages the Locale Menu offers. */
  languages: readonly LocaleOption<"en" | "ar">[];
  onLanguageChange: (value: "en" | "ar") => void;
  /** Accessible name of the Locale Trigger and its menu (e.g. “Language”). */
  languageLabel: string;
  /** The “More” Glass Icon Button (MD, Icon/More); omitted when not given. */
  more?: Omit<GlassIconButtonProps, "icon" | "size">;
  className?: string;
}

/**
 * *Toolbar Controls* (library 68:1414): Layout Switch · Locale Trigger · More, at the end of a
 * flow's toolbar. The order mirrors with the page direction.
 */
export function ToolbarControls({
  layout,
  onLayoutChange,
  layoutLabel,
  conversationLabel,
  stepByStepLabel,
  language,
  languages,
  onLanguageChange,
  languageLabel,
  more,
  className,
}: Readonly<ToolbarControlsProps>): React.JSX.Element {
  const showLayout =
    layout !== undefined &&
    onLayoutChange !== undefined &&
    layoutLabel !== undefined &&
    conversationLabel !== undefined &&
    stepByStepLabel !== undefined;
  return (
    <div className={cx("dw-toolbar-controls", className)}>
      {showLayout && (
        <LayoutSwitch
          value={layout}
          onChange={onLayoutChange}
          label={layoutLabel}
          conversationLabel={conversationLabel}
          stepByStepLabel={stepByStepLabel}
        />
      )}
      <LocaleMenu
        value={language}
        options={languages}
        onChange={onLanguageChange}
        label={languageLabel}
      />
      {more !== undefined && <GlassIconButton {...more} icon="More" size="MD" />}
    </div>
  );
}
