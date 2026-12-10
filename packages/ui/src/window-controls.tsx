import { cx } from "./cx.js";

export interface WindowControlsProps {
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  closeLabel?: string;
  minimizeLabel?: string;
  maximizeLabel?: string;
  decorative?: boolean;
  className?: string;
}

/**
 * *Window Controls* (library 563:2954): custom frameless close / minimise / zoom lights
 * bound to fixed OS primitives (`--ds-os-close`, `--ds-os-minimise`, `--ds-os-zoom`).
 */
export function WindowControls({
  onClose,
  onMinimize,
  onMaximize,
  closeLabel = "Close",
  minimizeLabel = "Minimise",
  maximizeLabel = "Zoom",
  decorative = false,
  className,
}: Readonly<WindowControlsProps>): React.JSX.Element {
  if (decorative || (!onClose && !onMinimize && !onMaximize)) {
    return (
      <span className={cx("dw-window-controls", className)} aria-hidden="true">
        <span className="dw-window-controls__dot" data-control="close" />
        <span className="dw-window-controls__dot" data-control="minimize" />
        <span className="dw-window-controls__dot" data-control="zoom" />
      </span>
    );
  }
  return (
    <div className={cx("dw-window-controls", className)} role="group">
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="close"
        aria-label={closeLabel}
        onClick={onClose}
      />
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="minimize"
        aria-label={minimizeLabel}
        onClick={onMinimize}
      />
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="zoom"
        aria-label={maximizeLabel}
        onClick={onMaximize}
      />
    </div>
  );
}
