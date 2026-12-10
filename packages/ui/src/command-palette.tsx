import type { ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";
import { Kbd, KeyboardHintRow, type KeyboardHintItem } from "./kbd.js";
import { useLightDismissDialog } from "./light-dismiss-dialog.js";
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
  /** A task key can match ahead of text results such as an action about the same task. */
  readonly matchKey?: string;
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
  suggestLabel?: (suggestion: string) => string;
  fallback?: Readonly<{ items: readonly CommandPaletteItem[]; description: string }>;
  askLabel?: string;
  askGroup?: string;
  onAskAssistant?: (query: string) => void;
  askFirst?: boolean;
  actionPreview?: Readonly<{ content: ReactNode; confirm: () => void; cancel: () => void }>;
  hints: readonly KeyboardHintItem[];
  className?: string;
}

function oneEditAway(query: string, candidate: string): boolean {
  if (query === candidate || Math.abs(query.length - candidate.length) > 1) return false;
  let index = 0;
  while (index < query.length && query[index] === candidate[index]) index += 1;
  const queryTail = query.slice(index);
  const candidateTail = candidate.slice(index);
  if (query.length < candidate.length) return queryTail === candidateTail.slice(1);
  if (candidate.length < query.length) return candidateTail === queryTail.slice(1);
  return (
    queryTail.slice(1) === candidateTail.slice(1) ||
    (queryTail.startsWith(candidateTail.charAt(1)) &&
      queryTail[1] === candidateTail[0] &&
      queryTail.slice(2) === candidateTail.slice(2))
  );
}

/** Keep exact keys ahead of text matches without promoting suggestions to exact results. */
function findCommands(
  items: readonly CommandPaletteItem[],
  trimmed: string,
  {
    fallback,
    suggestLabel,
    noResultsDescription,
  }: {
    fallback: CommandPaletteProps["fallback"];
    suggestLabel: CommandPaletteProps["suggestLabel"];
    noResultsDescription: CommandPaletteProps["noResultsDescription"];
  },
) {
  const normalized = trimmed.normalize("NFKC").toLowerCase();
  const terms = normalized.split(/\s+/);
  const matches =
    normalized === ""
      ? items
      : items.filter((item) => {
          const text = [item.title, item.subtitle, item.group, item.keywords, item.matchKey]
            .join(" ")
            .normalize("NFKC")
            .toLowerCase();
          return terms.every((term) => text.includes(term));
        });
  if (matches.length > 0) {
    const exact = matches.find((item) => item.matchKey?.toLowerCase() === normalized);
    const filtered =
      exact === undefined ? matches : [exact, ...matches.filter((item) => item !== exact)];
    return { hasMatches: true, filtered, emptyDescription: noResultsDescription };
  }
  if (fallback !== undefined) {
    return { hasMatches: false, filtered: fallback.items, emptyDescription: fallback.description };
  }
  if (suggestLabel !== undefined && terms.length === 1 && normalized.length >= 4) {
    const suggestion = items
      .flatMap(
        ({ title }) =>
          title
            .normalize("NFKC")
            .toLowerCase()
            .match(/[\p{L}\p{M}]+/gu) ?? [],
      )
      .find((word) => oneEditAway(normalized, word));
    if (suggestion !== undefined) {
      return {
        hasMatches: false,
        filtered: items.filter(({ title }) =>
          title.normalize("NFKC").toLowerCase().includes(suggestion),
        ),
        emptyDescription: suggestLabel(suggestion),
      };
    }
  }
  return { hasMatches: false, filtered: matches, emptyDescription: noResultsDescription };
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
  suggestLabel,
  fallback,
  askLabel,
  askGroup,
  onAskAssistant,
  askFirst = false,
  actionPreview,
  hints,
  className,
}: Readonly<CommandPaletteProps>): React.JSX.Element {
  const ref = useLightDismissDialog(open);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [activeIndex, setActiveIndex] = useState<number>();

  useEffect(() => {
    if (open) {
      setActiveIndex(undefined);
      queueMicrotask(() => inputRef.current?.focus());
    }
  }, [open]);

  const trimmed = query.trim();
  const { hasMatches, filtered, emptyDescription } = findCommands(items, trimmed, {
    fallback,
    suggestLabel,
    noResultsDescription,
  });
  const canAsk = onAskAssistant !== undefined && trimmed !== "";
  const ask: CommandPaletteItem | undefined =
    canAsk && askLabel !== undefined
      ? {
          id: "assistant-query",
          group: askGroup ?? askLabel,
          icon: "Sparkle",
          title: askLabel,
          shortcut: "⌘↵",
          onSelect: () => {
            onAskAssistant(trimmed);
          },
        }
      : undefined;

  const grouped = new Map<string, CommandPaletteItem[]>();
  const ordered = [...filtered];
  if (ask !== undefined) {
    if (askFirst) ordered.unshift(ask);
    else ordered.push(ask);
  }
  for (const item of ordered) {
    const list = grouped.get(item.group) ?? [];
    list.push(item);
    grouped.set(item.group, list);
  }
  const options = [...grouped.values()].flat();
  const first = !hasMatches && ask !== undefined ? options.indexOf(ask) : 0;
  const active = options.length === 0 ? 0 : Math.min(activeIndex ?? first, options.length - 1);

  useEffect(() => {
    setActiveIndex(undefined);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const active = ref.current?.querySelector('[role="option"][aria-selected="true"]');
    if (active instanceof HTMLElement) active.scrollIntoView({ block: "nearest" });
  }, [open, active, query]);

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
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (actionPreview) actionPreview.cancel();
        else onOpenChange(false);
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
              aria-activedescendant={
                options.length > 0 ? `${listboxId}-${String(active)}` : undefined
              }
              aria-label={placeholder}
              value={query}
              placeholder={placeholder}
              dir="auto"
              onChange={(e) => {
                onQueryChange(e.currentTarget.value);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "ArrowDown" && options.length > 0) {
                  e.preventDefault();
                  setActiveIndex((active + 1) % options.length);
                } else if (e.key === "ArrowUp" && options.length > 0) {
                  e.preventDefault();
                  setActiveIndex((active - 1 + options.length) % options.length);
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canAsk) {
                  e.preventDefault();
                  onOpenChange(false);
                  onAskAssistant(trimmed);
                } else if (
                  e.key === "Enter" &&
                  actionPreview !== undefined &&
                  activeIndex === undefined
                ) {
                  e.preventDefault();
                  actionPreview.confirm();
                } else if (e.key === "Enter" && options.length > 0) {
                  e.preventDefault();
                  runItem(options[active]);
                }
              }}
            />
            <Kbd>Esc</Kbd>
          </div>
          <Divider />
          {actionPreview?.content}
          <div id={listboxId} role="listbox" className="dw-cmd-palette__list">
            {!hasMatches && actionPreview === undefined && (
              <div className="dw-cmd-palette__empty">
                <p className="dw-cmd-palette__empty-title">
                  {trimmed === "" ? (emptyTitle ?? noResultsTitle) : noResultsTitle}
                </p>
                {emptyDescription && (
                  <p className="dw-cmd-palette__empty-desc">{emptyDescription}</p>
                )}
              </div>
            )}
            {[...grouped.entries()].map(([groupName, groupItems]) => (
              <div key={groupName} className="dw-cmd-palette__group">
                <p className="dw-cmd-palette__group-label">{groupName}</p>
                {groupItems.map((item) => {
                  flatIndex += 1;
                  const idx = flatIndex;
                  const isActive = idx === active;
                  return (
                    <button
                      key={item.id}
                      id={`${listboxId}-${String(idx)}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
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
            ))}
          </div>
          <KeyboardHintRow hints={hints} />
        </div>
      )}
    </dialog>
  );
}
