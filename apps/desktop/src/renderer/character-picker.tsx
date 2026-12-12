import { Icon } from "@diwan/ui";
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { AssistantCharacter } from "../main/preferences-schema.js";
import { ASSISTANT_CHARACTERS, characterNameKey } from "./assistant-character.js";
import { CharacterMark } from "./character-mark.js";
import { useT } from "./i18n.js";

function menuStyle(place: { top: number; inlineEnd: number; upward: boolean }): CSSProperties {
  const rtl = document.documentElement.dir === "rtl";
  return {
    top: place.top,
    left: rtl ? place.inlineEnd : undefined,
    right: rtl ? undefined : place.inlineEnd,
    transform: place.upward ? "translateY(-100%)" : undefined,
  };
}

function moveOptionFocus(event: KeyboardEvent<HTMLDivElement>): void {
  const options = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'),
  );
  const focused = document.activeElement;
  const current = focused instanceof HTMLButtonElement ? options.indexOf(focused) : -1;
  let index: number;
  switch (event.key) {
    case "ArrowDown":
      index = Math.min(current + 1, options.length - 1);
      break;
    case "ArrowUp":
      index = Math.max(current - 1, 0);
      break;
    case "Home":
      index = 0;
      break;
    case "End":
      index = options.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  options[index]?.focus();
}

/**
 * Appearance's character control: the current face and name, and the same pair on every row.
 * A native select cannot draw the Notch faces.
 */
export function CharacterPicker({
  value,
  onChange,
}: Readonly<{
  value: AssistantCharacter;
  onChange: (id: AssistantCharacter) => void;
}>): React.JSX.Element {
  const { t } = useT();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; inlineEnd: number; upward: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    if (trigger === null) return;
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 12;
      const upward = below < 340 && rect.top > below;
      const rtl = document.documentElement.dir === "rtl";
      setPlace({
        top: upward ? rect.top - 6 : rect.bottom + 6,
        inlineEnd: rtl ? rect.left : window.innerWidth - rect.right,
        upward,
      });
    };
    position();
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(".dw-character-picker__menu")) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", position);
    };
  }, [open]);

  const menuVisible = open && place !== null;
  useEffect(() => {
    if (menuVisible) {
      const list = listRef.current;
      const selected = list?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      (selected ?? list)?.focus();
    }
  }, [menuVisible]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      close();
      return;
    }
    moveOptionFocus(event);
  };

  const dialog = rootRef.current?.closest("dialog") ?? null;
  const menu =
    open && place !== null
      ? createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={t("appearance.character.label")}
            className="dw-character-picker__menu"
            style={menuStyle(place)}
            onKeyDown={onListKeyDown}
          >
            {ASSISTANT_CHARACTERS.map((id) => {
              const selected = id === value;
              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={selected}
                  className="dw-character-picker__option"
                  onClick={() => {
                    onChange(id);
                    close();
                  }}
                >
                  <span className="dw-character-picker__mark">
                    <CharacterMark id={id} />
                  </span>
                  <span className="dw-character-picker__name">{t(characterNameKey(id))}</span>
                  {selected && <Icon name="Check" size={14} />}
                </button>
              );
            })}
          </div>,
          dialog ?? document.body,
        )
      : null;

  return (
    <div className="dw-character-picker" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="dw-character-picker__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={t("appearance.character.label")}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <span className="dw-character-picker__mark">
          <CharacterMark id={value} />
        </span>
        <span className="dw-character-picker__name">{t(characterNameKey(value))}</span>
        <Icon name="Chevron Down" size={14} />
      </button>
      {menu}
    </div>
  );
}
