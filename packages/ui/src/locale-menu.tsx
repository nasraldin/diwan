import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";

export interface LocaleOption<T extends string> {
  value: T;
  /** The language's own name, in its own script (e.g. “العربية”). */
  nativeName: string;
  /** Its name in the interface language (e.g. “Arabic”). */
  name: string;
}

export interface LocaleMenuProps<T extends string> {
  /** The current language. */
  value: T;
  options: readonly LocaleOption<T>[];
  onChange: (value: T) => void;
  /** Accessible name of the trigger and the menu (e.g. “Language”). */
  label: string;
  /** Figma *Manage*: the footer item to Settings › Language & region, shown only when given. */
  manage?: { label: string; onSelect: () => void };
  className?: string;
}

/**
 * *Locale Trigger* (library 476:583, Icon and text) and the *Locale Menu* it opens (476:865,
 * Few): the globe, the current language's own name and a chevron; the menu lists each language
 * in its own script with its name in the interface language, and checks the current one
 * (ARIA menu button: arrows, Home/End, Enter/Space, Esc).
 */
export function LocaleMenu<T extends string>({
  value,
  options,
  onChange,
  label,
  manage,
  className,
}: Readonly<LocaleMenuProps<T>>): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const current = options.find((option) => option.value === value);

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

  return (
    <div ref={rootRef} className={cx("dw-locale-menu", className)} data-open={open || undefined}>
      <button
        ref={triggerRef}
        type="button"
        className="dw-locale-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={current === undefined ? label : `${label}: ${current.nativeName}`}
        onClick={() => {
          setOpen((was) => !was);
        }}
        onKeyDown={onTriggerKeyDown}
      >
        <Icon name="Globe" size={16} />
        {current !== undefined && (
          <bdi className="dw-locale-menu__current" lang={current.value}>
            {current.nativeName}
          </bdi>
        )}
        <Icon name="Chevron Down" size={12} className="dw-locale-menu__chevron" />
      </button>
      {open && (
        <div
          id={menuId}
          className="dw-locale-menu__menu"
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={option.value === value}
              tabIndex={-1}
              className="dw-locale-menu__item"
              onClick={() => {
                close();
                if (option.value !== value) onChange(option.value);
              }}
            >
              <span className="dw-locale-menu__names">
                <bdi className="dw-locale-menu__native" lang={option.value}>
                  {option.nativeName}
                </bdi>
                <span className="dw-locale-menu__name">{option.name}</span>
              </span>
              {option.value === value && (
                <Icon name="Check" size={16} className="dw-locale-menu__check" />
              )}
            </button>
          ))}
          {manage !== undefined && (
            <>
              <span className="dw-locale-menu__divider" aria-hidden="true" />
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="dw-locale-menu__manage"
                onClick={() => {
                  close();
                  manage.onSelect();
                }}
              >
                <Icon name="Plus" size={16} />
                <span>{manage.label}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
