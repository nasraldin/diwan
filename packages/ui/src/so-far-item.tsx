import { AnimatePresence, motion } from "motion/react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface SoFarItemProps {
  /** Figma `State`. Current is marked `aria-current="step"`. */
  state: "Done" | "Current" | "Upcoming";
  /** e.g. “Runs on”. */
  label: string;
  /** e.g. “This Mac”; “—” while upcoming. */
  value: string;
  /** The last item hides the line under its node (Figma `Show line` = false). */
  last?: boolean;
  /** The state in words for screen readers (e.g. “Done”). */
  stateLabel?: string;
  /** When set, clicking the item jumps back to edit that step. */
  onSelect?: () => void;
  /** Accessible label for the jump-back button (e.g. “Go back to Account”). */
  selectLabel?: string;
  className?: string;
}

const NODE_SPRING = { type: "spring", stiffness: 420, damping: 24, mass: 0.7 } as const;

/**
 * *So-far Item* (library 50:275): one entry of the “Your Diwan so far” rail. Render inside an
 * `<ol>`.
 */
export function SoFarItem({
  state,
  label,
  value,
  last = false,
  stateLabel,
  onSelect,
  selectLabel,
  className,
}: Readonly<SoFarItemProps>): React.JSX.Element {
  const content = (
    <>
      <span className="dw-so-far-item__rail" aria-hidden="true">
        <motion.span
          className="dw-so-far-item__node"
          initial={false}
          animate={{ scale: state === "Current" ? [1, 1.08, 1] : 1 }}
          transition={NODE_SPRING}
        >
          <AnimatePresence mode="wait" initial={false}>
            {state === "Done" && (
              <motion.span
                key="done"
                className="dw-so-far-item__icon"
                initial={{ scale: 0.35, rotate: -32, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={NODE_SPRING}
              >
                <Icon name="Check" size={14} />
              </motion.span>
            )}
            {state === "Current" && (
              <motion.span
                key="current"
                className="dw-so-far-item__dot"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: [1, 1.22, 1], opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{
                  scale: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
                  opacity: { duration: 0.2 },
                }}
              />
            )}
          </AnimatePresence>
        </motion.span>
        {!last && (
          <motion.span
            className="dw-so-far-item__line"
            initial={false}
            animate={{ opacity: state === "Done" ? 0.45 : 1 }}
            transition={{ duration: 0.28 }}
          />
        )}
      </span>
      <span className="dw-so-far-item__text">
        <bdi className="dw-so-far-item__label">{label}</bdi>
        {stateLabel !== undefined && <span className="dw-visually-hidden">, {stateLabel}</span>}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={value}
            className="dw-so-far-item__value-wrap"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <bdi className="dw-so-far-item__value">{value}</bdi>
          </motion.span>
        </AnimatePresence>
      </span>
    </>
  );

  return (
    <li
      className={cx("dw-so-far-item", className)}
      data-state={state.toLowerCase()}
      data-selectable={onSelect !== undefined || undefined}
      aria-current={state === "Current" ? "step" : undefined}
    >
      {onSelect === undefined ? (
        content
      ) : (
        <button
          type="button"
          className="dw-so-far-item__button"
          aria-label={selectLabel ?? label}
          onClick={onSelect}
        >
          {content}
        </button>
      )}
    </li>
  );
}
