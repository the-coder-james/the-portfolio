import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";

export interface FilterOption {
  id: string;
  name: string;
  /** Projects this option would show, given the search and the other filters. */
  count: number;
}

/** The box's words, in the page's language. */
export interface FilterSelectStrings {
  /** Screen-reader lead-in before the facet name: "Filter by". */
  filterBy: string;
  /** After "+2": " more". */
  more: string;
  /** The value shown when nothing is chosen: "all". */
  all: string;
  /** The popover's clear button: "clear". */
  clear: string;
  /** The sheet's close button (phone): "Done". */
  done: string;
  /** An option's count for one project, "{n} project", and for any other number. */
  countOne: string;
  countMany: string;
}

interface FilterSelectProps {
  /** The box's id, so the page can hand focus to it. */
  id?: string;
  /** The facet's name, printed in the box: "Platform", "Role", "Via". */
  label: string;
  options: FilterOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  strings: FilterSelectStrings;
  /**
   * Open as a sheet from the foot of the screen (a phone) rather than a
   * popover under the box: a list a thumb can reach, the page dimmed behind
   * it, modal until Done (or Escape, or a tap outside).
   */
  sheet?: boolean;
}

/**
 * A select box that takes more than one value.
 *
 * A native <select multiple> renders as an always-open list box several rows
 * tall, which this one-line control row has no room for, and a native single
 * select cannot hold two values at all. This is the closed-box look of the old
 * select with a checkbox list behind it.
 *
 * The list is the ARIA listbox pattern with aria-multiselectable: focus stays
 * on the list and aria-activedescendant moves, so screen readers announce each
 * option with its selected state. Arrow keys move, Space or Enter toggles,
 * Home/End jump, a letter jumps to the next option starting with it, and Escape
 * or Tab closes and returns to the box. Choosing does not close the list --
 * picking three tags is three presses, not three trips.
 *
 * Radix Popover does the placement, the portal (so no section's clip or a
 * scroll region's mask can cut the list off) and dismissal on an outside click.
 */
export function FilterSelect({ id, label, options, selected, onChange, strings: t, sheet = false }: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const baseId = useId();
  const optionId = (i: number) => `${baseId}-option-${i}`;
  const chosen = new Set(selected);

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    // Kept in the list's own order, so the box and the chips read the same
    // whichever order the values were picked in.
    onChange(options.filter((o) => next.has(o.id)).map((o) => o.id));
  };

  // Keep the active option inside the list's own viewport. Not
  // scrollIntoView: that walks every scrolling ancestor and would move the
  // page under the open list.
  const reveal = (i: number) => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>(`#${CSS.escape(optionId(i))}`);
    if (!list || !el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  };

  const move = (i: number) => {
    const next = Math.max(0, Math.min(options.length - 1, i));
    setActiveIndex(next);
    reveal(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(activeIndex + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(activeIndex - 1);
        break;
      case "Home":
        e.preventDefault();
        move(0);
        break;
      case "End":
        e.preventDefault();
        move(options.length - 1);
        break;
      case " ":
      case "Enter":
        e.preventDefault();
        if (options[activeIndex]) toggle(options[activeIndex].id);
        break;
      case "Tab":
        // The list lives in a portal at the end of <body>, so the browser's
        // next Tab stop from here is nowhere near the box. Close instead;
        // Radix hands focus back to the box, and the next Tab carries on from
        // there through the row.
        e.preventDefault();
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
          const k = e.key.toLowerCase();
          const n = options.length;
          for (let step = 1; step <= n; step++) {
            const i = (activeIndex + step) % n;
            if (options[i].name.toLowerCase().startsWith(k)) {
              move(i);
              break;
            }
          }
        }
    }
  };

  const first = options.find((o) => o.id === selected[0]);
  const active = selected.length > 0;

  return (
    <Popover.Root
      // A sheet is modal: the page behind it takes no pointer and no focus.
      modal={sheet}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Open on the first chosen option, so the reader lands on what is
        // already set rather than back at the top.
        if (next) setActiveIndex(Math.max(0, options.findIndex((o) => chosen.has(o.id))));
      }}
    >
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          // Overrides the Trigger's "dialog": what opens is a list of choices.
          aria-haspopup="listbox"
          className="filter-select"
          data-active={active ? "true" : undefined}
        >
          <span className="sr-only">{t.filterBy} </span>
          <span className="filter-select-key">{label}:</span>
          <span className="filter-select-value">{first ? first.name : t.all}</span>
          {selected.length > 1 && (
            <span className="filter-select-more">
              +{selected.length - 1}
              <span className="sr-only"> {t.more}</span>
            </span>
          )}
          <ChevronDown size={13} aria-hidden="true" className="filter-select-caret" />
        </button>
      </Popover.Trigger>

      {/* The page dimmed behind the sheet; a tap on it is a tap outside, which
          Radix already answers by closing. Outside the Portal: its Slot takes
          exactly one child, and a second one threw and unmounted the whole
          index. Fixed, it needs no portal. */}
      {sheet && open && <div className="filter-sheet-backdrop" aria-hidden="true" />}

      <Popover.Portal>
        <Popover.Content
          className={sheet ? "filter-popover is-sheet" : "filter-popover"}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          // Focus the list, not the first focusable inside the content (the
          // clear button), and without letting focus() scroll the page.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            listRef.current?.focus({ preventScroll: true });
          }}
        >
          <div className="filter-popover-head">
            <span aria-hidden="true">{label}</span>
            <button
              type="button"
              className="filter-popover-clear"
              onClick={() => {
                onChange([]);
                listRef.current?.focus({ preventScroll: true });
              }}
              disabled={!active}
            >
              {t.clear}<span className="sr-only"> {label}</span>
            </button>
            {sheet && (
              <Popover.Close asChild>
                <button type="button" className="filter-sheet-done">{t.done}</button>
              </Popover.Close>
            )}
          </div>
          <ul
            ref={listRef}
            role="listbox"
            aria-multiselectable="true"
            aria-label={`${t.filterBy} ${label}`}
            aria-activedescendant={options.length ? optionId(activeIndex) : undefined}
            tabIndex={0}
            onKeyDown={onKeyDown}
            className="filter-listbox"
          >
            {options.map((o, i) => (
              <li
                key={o.id}
                id={optionId(i)}
                role="option"
                aria-selected={chosen.has(o.id)}
                data-active={i === activeIndex ? "true" : undefined}
                data-empty={o.count === 0 ? "true" : undefined}
                className="filter-option"
                onPointerMove={() => setActiveIndex(i)}
                onClick={() => {
                  setActiveIndex(i);
                  toggle(o.id);
                }}
              >
                <span className="filter-check" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
                <span className="filter-option-name">{o.name}</span>
                <span className="filter-option-count" aria-hidden="true">{o.count}</span>
                <span className="sr-only">, {(o.count === 1 ? t.countOne : t.countMany).replace("{n}", String(o.count))}</span>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
