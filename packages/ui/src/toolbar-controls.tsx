import { cx } from "./cx.js";
import { GlassIconButton, type GlassIconButtonProps } from "./glass-icon-button.js";
import { LanguageSwitch } from "./language-switch.js";
import { type FlowLayout, LayoutSwitch } from "./layout-switch.js";

export interface ToolbarControlsProps {
  layout: FlowLayout;
  onLayoutChange: (value: FlowLayout) => void;
  /** Accessible name of the Layout Switch (e.g. “Layout”). */
  layoutLabel: string;
  conversationLabel: string;
  stepByStepLabel: string;
  language: "en" | "ar";
  onLanguageChange: (value: "en" | "ar") => void;
  /** Accessible name of the Language Switch (e.g. “Language”). */
  languageLabel: string;
  /** The “More” Glass Icon Button (MD, Icon/More); omitted when not given. */
  more?: Omit<GlassIconButtonProps, "icon" | "size">;
  className?: string;
}

/**
 * *Toolbar Controls* (library 68:1414): Layout Switch · Language Switch · More, at the end of a
 * flow's toolbar. The order mirrors with the page direction.
 */
export function ToolbarControls({
  layout,
  onLayoutChange,
  layoutLabel,
  conversationLabel,
  stepByStepLabel,
  language,
  onLanguageChange,
  languageLabel,
  more,
  className,
}: Readonly<ToolbarControlsProps>): React.JSX.Element {
  return (
    <div className={cx("dw-toolbar-controls", className)}>
      <LayoutSwitch
        value={layout}
        onChange={onLayoutChange}
        label={layoutLabel}
        conversationLabel={conversationLabel}
        stepByStepLabel={stepByStepLabel}
      />
      <LanguageSwitch value={language} onChange={onLanguageChange} label={languageLabel} />
      {more !== undefined && <GlassIconButton {...more} icon="More" size="MD" />}
    </div>
  );
}
