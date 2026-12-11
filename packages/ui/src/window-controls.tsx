import { cx } from "./cx.js";

export interface WindowControlsProps {
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  label?: string;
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
  label = "Window",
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
    <fieldset className={cx("dw-window-controls", className)}>
      <legend className="dw-visually-hidden">{label}</legend>
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="close"
        aria-label={closeLabel}
        disabled={onClose === undefined}
        onClick={onClose}
      />
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="minimize"
        aria-label={minimizeLabel}
        disabled={onMinimize === undefined}
        onClick={onMinimize}
      />
      <button
        type="button"
        className="dw-window-controls__dot dw-window-controls__btn"
        data-control="zoom"
        aria-label={maximizeLabel}
        disabled={onMaximize === undefined}
        onClick={onMaximize}
      />
    </fieldset>
  );
}
