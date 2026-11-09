import { type ReactNode, forwardRef } from "react";

import { cx } from "./cx.js";

export interface TerminalProps {
  /** Figma `State`: Live (green dot) or Read-only (grey dot). */
  state: "Live" | "Read-only";
  /** The header line, e.g. “Live · codex · diwan/RUN-4-…”. Shown left to right. */
  status: string;
  /** The terminal surface (xterm.js mounts here); always left to right. */
  children?: ReactNode;
  className?: string;
}

/** *Terminal*: the xterm-style panel. Its content is always left to right, in Arabic too. */
export const Terminal = forwardRef<HTMLDivElement, TerminalProps>(function Terminal(
  { state, status, children, className },
  ref,
) {
  return (
    <div className={cx("dw-terminal", className)} data-state={state.toLowerCase()} dir="ltr">
      <div className="dw-terminal__head">
        <span className="dw-terminal__dot" aria-hidden="true" />
        <span className="dw-terminal__status">{status}</span>
      </div>
      <div ref={ref} className="dw-terminal__screen">
        {children}
      </div>
    </div>
  );
});
