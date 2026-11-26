import { cx } from "./cx.js";
import { GlassIconButton } from "./glass-icon-button.js";

export interface PanelHeaderProps {
  /** e.g. “Opened by Moca Studio” (shown upper case in Latin scripts). */
  overline: string;
  title: string;
  description?: string;
  /** Figma `Show close`: the close button shows only when given. */
  close?: { label: string; onClick: () => void };
  /** Id of the title, for the panel's `aria-labelledby`. */
  titleId?: string;
  /** Heading level of the title. Default 2. */
  level?: 2 | 3;
  className?: string;
}

/** *Panel Header* (library 70:1396): heads a rich panel, beside the chat or as a page. */
export function PanelHeader({
  overline,
  title,
  description,
  close,
  titleId,
  level = 2,
  className,
}: Readonly<PanelHeaderProps>): React.JSX.Element {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <header className={cx("dw-panel-header", className)}>
      <div className="dw-panel-header__text">
        <p className="dw-panel-header__overline">{overline}</p>
        <Heading id={titleId} className="dw-panel-header__title">
          {title}
        </Heading>
        {description !== undefined && <p className="dw-panel-header__description">{description}</p>}
      </div>
      {close !== undefined && (
        <GlassIconButton icon="Close" size="SM" label={close.label} onClick={close.onClick} />
      )}
    </header>
  );
}
