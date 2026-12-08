import { useEffect, useId, useRef, useState } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Kbd, KeyboardHintRow, type KeyboardHintItem } from "./kbd.js";
import { Divider } from "./primitives.js";
import type { TileColor } from "./settings-row.js";

export interface CommandPaletteItem {
  readonly id: string;
  readonly group: string;
  readonly icon: IconName;
  readonly tile?: TileColor;
  readonly title: string;
  readonly subtitle?: string;
  readonly shortcut?: string;
  readonly keywords?: string;
  readonly onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  items: readonly CommandPaletteItem[];
  emptyTitle?: string;
  noResultsTitle: string;
  noResultsDescription?: string;
  askLabel?: string;
  onAskAssistant?: (query: string) => void;
  hints: readonly KeyboardHintItem[];
  className?: string;
}

/**
 * *Command Palette* (library 742:29346): 600 px glass palette supporting grouped commands,
 * task-key direct jumps, Ask Assistant fallback (⌘↵) and ↑/↓/↵/Esc navigation.
 */
export function CommandPalette({
  open,
  onOpenChange,
  query,
  onQueryChange,
  placeholder,
  items,
  emptyTitle,
  noResultsTitle,
  noResultsDescription,
  askLabel,
  onAskAssistant,
  hints,
  className,
}: Readonly<CommandPaletteProps>): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setActiveIndex(0);
      queueMicrotask(() => inputRef.current?.focus());
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const trimmed = query.trim().toLowerCase();
  const filtered =
    trimmed === ""
      ? items
      : items.filter(
          (item) =>
            item.title.toLowerCase().includes(trimmed) ||
            (item.subtitle?.toLowerCase().includes(trimmed) ?? false) ||
            item.group.toLowerCase().includes(trimmed) ||
            (item.keywords?.toLowerCase().includes(trimmed) ?? false),
        );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const active = ref.current?.querySelector('[role="option"][aria-selected="true"]');
    if (active instanceof HTMLElement) active.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, query]);

  const grouped = new Map<string, CommandPaletteItem[]>();
  for (const item of filtered) {
    const list = grouped.get(item.group) ?? [];
    list.push(item);
    grouped.set(item.group, list);
  }

  const runItem = (item: CommandPaletteItem | undefined) => {
    if (!item) return;
    onOpenChange(false);
    item.onSelect();
  };

  let flatIndex = -1;

  return (
    <dialog
      ref={ref}
      className={cx("dw-cmd-palette", className)}
      aria-label={placeholder}
      onCancel={(e) => {
        e.preventDefault();
        onOpenChange(false);
      }}
      onClick={(e) => {
        if (e.target === ref.current) onOpenChange(false);
      }}
    >
      {open && (
        <div className="dw-cmd-palette__surface">
          <div className="dw-cmd-palette__search">
            <Icon name="Search" size={18} />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-label={placeholder}
              value={query}
              placeholder={placeholder}
              dir="auto"
              onChange={(e) => {
                onQueryChange(e.currentTarget.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && filtered.length > 0) {
                  e.preventDefault();
                  setActiveIndex((i) => (i + 1) % filtered.length);
                } else if (e.key === "ArrowUp" && filtered.length > 0) {
                  e.preventDefault();
                  setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
                } else if (
                  e.key === "Enter" &&
                  (e.metaKey || e.ctrlKey) &&
                  onAskAssistant &&
                  query.trim() !== ""
                ) {
                  e.preventDefault();
                  onOpenChange(false);
                  onAskAssistant(query.trim());
                } else if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  runItem(filtered[activeIndex]);
                }
              }}
            />
            {query !== "" && <Kbd>Esc</Kbd>}
          </div>
          <Divider />
          <div id={listboxId} role="listbox" className="dw-cmd-palette__list">
            {filtered.length === 0 ? (
              <div className="dw-cmd-palette__empty">
                <p className="dw-cmd-palette__empty-title">
                  {trimmed === "" ? (emptyTitle ?? noResultsTitle) : noResultsTitle}
                </p>
                {noResultsDescription && (
                  <p className="dw-cmd-palette__empty-desc">{noResultsDescription}</p>
                )}
                {onAskAssistant && askLabel && query.trim() !== "" && (
                  <button
                    type="button"
                    className="dw-cmd-palette__ask"
                    onClick={() => {
                      onOpenChange(false);
                      onAskAssistant(query.trim());
                    }}
                  >
                    <Icon name="Sparkle" size={16} />
                    <span>{askLabel}</span>
                    <Kbd>⌘↵</Kbd>
                  </button>
                )}
              </div>
            ) : (
              [...grouped.entries()].map(([groupName, groupItems]) => (
                <div key={groupName} className="dw-cmd-palette__group">
                  <p className="dw-cmd-palette__group-label">{groupName}</p>
                  {groupItems.map((item) => {
                    flatIndex += 1;
                    const idx = flatIndex;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        className="dw-cmd-palette__row"
                        data-active={isActive ? "true" : undefined}
                        onMouseEnter={() => {
                          setActiveIndex(idx);
                        }}
                        onClick={() => {
                          runItem(item);
                        }}
                      >
                        <span
                          className="dw-cmd-palette__tile"
                          data-tile={item.tile ?? "indigo"}
                          aria-hidden="true"
                        >
                          <Icon name={item.icon} size={14} />
                        </span>
                        <span className="dw-cmd-palette__text">
                          <span className="dw-cmd-palette__row-title">{item.title}</span>
                          {item.subtitle && (
                            <span className="dw-cmd-palette__row-sub">{item.subtitle}</span>
                          )}
                        </span>
                        {item.shortcut ? (
                          <Kbd>{item.shortcut}</Kbd>
                        ) : (
                          <span className="dw-cmd-palette__enter dw-mono" aria-hidden="true">
                            ↵
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <KeyboardHintRow hints={hints} />
        </div>
      )}
    </dialog>
  );
}
