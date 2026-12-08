import { Icon } from "@diwan/ui";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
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
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; inlineEnd: number; upward: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    const trigger = rootRef.current?.querySelector("button");
    if (trigger === null || trigger === undefined) return;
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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", position);
    };
  }, [open]);

  const dialog = rootRef.current?.closest("dialog") ?? null;
  const menu =
    open && place !== null
      ? createPortal(
          <div
            id={listId}
            role="listbox"
            aria-label={t("appearance.character.label")}
            className="dw-character-picker__menu"
            style={menuStyle(place)}
          >
            {ASSISTANT_CHARACTERS.map((id) => {
              const selected = id === value;
              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className="dw-character-picker__option"
                  onClick={() => {
                    onChange(id);
                    setOpen(false);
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
