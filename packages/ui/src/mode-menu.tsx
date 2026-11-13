import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export type ActionMode = "Auto" | "Notify" | "Ask" | "Off";

const ALL_MODES: readonly ActionMode[] = ["Auto", "Notify", "Ask", "Off"];

export interface ModeMenuProps {
  /** Figma `Mode`. */
  mode: ActionMode;
  /** The visible name of each mode, in the current language. */
  modeLabels: Record<ActionMode, string>;
  onChange: (mode: ActionMode) => void;
  /** What the menu sets, for screen readers (e.g. the action: “Merge to main”). */
  label: string;
  /** The modes offered. Default all four. */
  modes?: readonly ActionMode[];
  /** A “Why?” item after the modes, shown only when given. */
  why?: { label: string; onSelect: () => void };
  disabled?: boolean;
  className?: string;
}

/**
 * *Mode Menu* (library 68:1363): the mode pill of a Settings Row. It opens a menu of the modes
 * (ARIA menu button: arrows, Home/End, Enter/Space, Esc).
 */
export function ModeMenu({
  mode,
  modeLabels,
  onChange,
  label,
  modes = ALL_MODES,
  why,
  disabled,
  className,
}: Readonly<ModeMenuProps>): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const items = (): HTMLElement[] =>
    Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    const checked = items().find((item) => item.getAttribute("aria-checked") === "true");
    (checked ?? items()[0])?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") setOpen(false);
  };

  const choose = (next: ActionMode) => {
    close();
    if (next !== mode) onChange(next);
  };

  return (
    <div ref={rootRef} className={cx("dw-mode-menu", className)} data-open={open || undefined}>
      <button
        ref={triggerRef}
        type="button"
        className="dw-mode-menu__trigger"
        data-mode={mode.toLowerCase()}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: ${modeLabels[mode]}`}
        disabled={disabled}
        onClick={() => {
          setOpen((value) => !value);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="dw-mode-menu__dot" aria-hidden="true" />
        <span>{modeLabels[mode]}</span>
        <Icon name="Chevron Down" size={12} />
      </button>
      {open && (
        <div
          id={menuId}
          className="dw-mode-menu__menu"
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
        >
          {modes.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === mode}
              tabIndex={-1}
              className="dw-mode-menu__item"
              data-mode={option.toLowerCase()}
              onClick={() => {
                choose(option);
              }}
            >
              <span className="dw-mode-menu__dot" aria-hidden="true" />
              <span>{modeLabels[option]}</span>
              {option === mode && <Icon name="Check" size={14} className="dw-mode-menu__check" />}
            </button>
          ))}
          {why !== undefined && (
            <>
              <hr className="dw-mode-menu__separator" />
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="dw-mode-menu__item"
                onClick={() => {
                  close();
                  why.onSelect();
                }}
              >
                <Icon name="Question" size={14} />
                <span>{why.label}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
