import { useEffect, useMemo, useRef, useState } from "react";
import { FilterSelect, type FilterSelectStrings } from "@/components/projects/FilterSelect";
import { SP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { FACETS, NO_SELECTION, filterWorks, isCodeLink, normalise, optionCounts, type Facet, type Selection } from "@/lib/works";
import type { ImageSet } from "@/lib/images";
import { langRuns, type Lang } from "@/lib/i18n";

export interface WorkItem {
  key: string;
  title: string;
  year: string;
  description: string;
  siteurl: string | null;
  reason: string | null;
  tags: string[];
  role: string;
  provider: string;
  ids: Record<Facet, string[]>;
  image: ImageSet;
  alt: string;
}

export interface WorksIndexStrings {
  search: string;
  searchPlaceholder: string;
  clearSearch: string;
  filterBy: string;
  more: string;
  allValues: string;
  clearBox: string;
  done: string;
  clear: string;
  countOne: string;
  count: string;
  showing: string;
  filteredBy: string;
  removeFilter: string;
  layout: string;
  list: string;
  grid: string;
  empty: string;
  reset: string;
  visit: string;
  viewCode: string;
  noLink: string;
  showMore: string;
  filters: Record<Facet, string>;
}

interface Props {
  /** The page's language: Japanese names in English descriptions are marked. */
  lang: Lang;
  items: WorkItem[];
  facets: Record<Facet, { id: string; name: string }[]>;
  strings: WorksIndexStrings;
}

/** Items per batch on a phone, where the page grows with them. */
const PHONE_BATCH = 8;

const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

function Picture({ img, alt, sizes, className }: { img: ImageSet; alt: string; sizes: string; className?: string }) {
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={img.avif} sizes={sizes} />
      <img src={img.src} srcSet={img.webp} sizes={sizes} width={img.width} height={img.height} alt={alt} loading="lazy" decoding="async" />
    </picture>
  );
}

/**
 * Every project, searchable and filterable, as a list (the default) or a grid.
 *
 * The server renders the whole list, so without script every project is on
 * the page; each list row is a native <details> whose screenshot, description
 * and link open in place (and whose lazy image is fetched only when opened).
 * On a phone the list grows a batch at a time once script runs.
 */
export function WorksIndex({ lang, items, facets, strings: t }: Props) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Selection>(NO_SELECTION);
  const [view, setView] = useState<"list" | "grid">("list");
  const isSP = useMediaQuery(SP_QUERY);
  // null: everything. The server and the first client render agree on that.
  const [limit, setLimit] = useState<number | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusFrom = useRef<number | null>(null);

  const filtered = useMemo(() => filterWorks(items, query, selected), [items, query, selected]);

  // A phone shows a batch, and a new search or filter starts it again.
  useEffect(() => {
    setLimit(isSP ? PHONE_BATCH : null);
  }, [isSP, query, selected]);

  const shown = limit === null ? filtered : filtered.slice(0, limit);
  const remaining = filtered.length - shown.length;
  // The server renders every row and cannot know it is on a phone. CSS trims
  // the first render to a batch on a phone (only when script runs) and shows
  // this button there, so hydration changes nothing on screen -- trimming
  // after hydration collapsed the page under a reader who had landed on a
  // section below. On PC the button is hidden by CSS while limit is null.
  const moreButton = limit === null ? filtered.length > PHONE_BATCH : remaining > 0;

  // "Show more" may leave with the last batch, so focus goes to the first
  // item it brought in rather than falling to <body>.
  useEffect(() => {
    const from = focusFrom.current;
    if (from === null) return;
    focusFrom.current = null;
    listRef.current?.querySelectorAll<HTMLElement>(":scope > li")[from]?.focus();
  }, [limit]);

  const options = useMemo(() => {
    const out = {} as Record<Facet, { id: string; name: string; count: number }[]>;
    for (const f of FACETS) {
      const counts = optionCounts(items, query, selected, f, facets[f].map((o) => o.id));
      out[f] = facets[f].map((o) => ({ ...o, count: counts[o.id] ?? 0 }));
    }
    return out;
  }, [items, facets, query, selected]);

  const setFacet = (f: Facet, ids: string[]) => setSelected((s) => ({ ...s, [f]: ids }));
  const hasFilters = FACETS.some((f) => selected[f].length > 0);
  const nameOf = (f: Facet, id: string) => facets[f].find((o) => o.id === id)?.name ?? id;
  const boxId = (f: Facet) => `works-filter-${f}`;
  const focusBox = (f: Facet) => document.getElementById(boxId(f))?.focus();

  // A control that removes itself (a chip, "Clear filters", the search's
  // clear button) hands focus on first, or it falls to <body> and a keyboard
  // reader starts again from the top of the page (P2-QA-05). Each target
  // stays mounted through the change, so it is focused before the state moves.
  const chips = FACETS.flatMap((f) => selected[f].map((id) => ({ f, id })));
  const removeChip = (i: number, target: HTMLElement) => {
    const { f, id } = chips[i];
    // The next chip, or the box the value came from when it was the last.
    const next = target.parentElement?.querySelectorAll<HTMLElement>(".works-chip")[i + 1];
    if (next) next.focus();
    else focusBox(f);
    setFacet(f, selected[f].filter((v) => v !== id));
  };
  const clearFilters = () => {
    focusBox(FACETS[0]);
    setSelected(NO_SELECTION);
  };
  const clearSearch = () => {
    searchRef.current?.focus();
    setQuery("");
  };
  const reset = () => {
    searchRef.current?.focus();
    setQuery("");
    setSelected(NO_SELECTION);
  };

  const selectStrings: FilterSelectStrings = {
    filterBy: t.filterBy, more: t.more, all: t.allValues, clear: t.clearBox, done: t.done, countOne: t.countOne, countMany: t.count,
  };

  // Japanese names in an English description are marked lang="ja", as text:
  // the description is data, never markup.
  const description = (p: WorkItem) =>
    langRuns(p.description, lang).map((r, i) => (r.lang ? <span key={i} lang={r.lang}>{r.text}</span> : r.text));

  const link = (p: WorkItem) =>
    p.siteurl ? (
      <a className="text-link" href={p.siteurl}>
        {isCodeLink(p.siteurl) ? t.viewCode : t.visit}<span className="sr-only">: {p.title}</span>
      </a>
    ) : (
      <p className="work-nolink">{t.noLink}{p.reason && <span>. {p.reason}</span>}</p>
    );

  return (
    <div className="works-browser" data-batched={limit === null ? undefined : "true"}>
      <div className="works-tools">
        <div className="works-search">
          <label className="sr-only" htmlFor="works-search">{t.search}</label>
          <input
            ref={searchRef}
            id="works-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            autoComplete="off"
          />
          {normalise(query) && (
            <button type="button" className="works-search-clear" onClick={clearSearch}>
              <span aria-hidden="true">×</span>
              <span className="sr-only">{t.clearSearch}</span>
            </button>
          )}
        </div>
        <div className="works-filters">
          {FACETS.map((f) => (
            <FilterSelect
              key={f}
              id={boxId(f)}
              label={t.filters[f]}
              options={options[f]}
              selected={selected[f]}
              onChange={(ids) => setFacet(f, ids)}
              strings={selectStrings}
              sheet={isSP}
            />
          ))}
        </div>
        <div className="works-view" role="group" aria-label={t.layout}>
          {(["list", "grid"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === "list" ? t.list : t.grid}
            </button>
          ))}
        </div>
      </div>

      {hasFilters && (
        <div className="works-chips">
          <span className="works-chips-label">{t.filteredBy}</span>
          {chips.map(({ f, id }, i) => (
            <button
              key={`${f}-${id}`}
              type="button"
              className="works-chip"
              aria-label={fill(t.removeFilter, { name: nameOf(f, id) })}
              onClick={(e) => removeChip(i, e.currentTarget)}
            >
              {nameOf(f, id)} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className="works-chips-clear" onClick={clearFilters}>
            {t.clear}
          </button>
        </div>
      )}

      <p className="works-status" role="status" aria-live="polite">
        {fill(t.showing, { shown: shown.length, total: filtered.length })}
      </p>

      {filtered.length === 0 ? (
        <div className="works-empty">
          <p>{t.empty}</p>
          <button type="button" className="btn-line" onClick={reset}>{t.reset}</button>
        </div>
      ) : view === "list" ? (
        <ul className="works-list" ref={listRef}>
          {shown.map((p) => (
            <li key={p.key} className="works-row" tabIndex={-1}>
              <details>
                <summary>
                  <span className="works-row-year">{p.year}</span>
                  {/* The inner span: the outer is the container its Japanese size is measured against. */}
                  <span className="works-row-title"><span>{p.title}</span></span>
                  <span className="works-row-tags">{p.tags.join(" / ")}</span>
                  <span className="works-row-role">{p.role}</span>
                  <span className="works-row-mark" aria-hidden="true" />
                </summary>
                <div className="works-row-detail">
                  <Picture img={p.image} alt={p.alt} sizes="(min-width: 768px) 360px, 100vw" className="works-row-shot" />
                  <div className="works-row-body">
                    <p className="work-meta">
                      <span>{p.provider}</span>
                      <span>{p.role}</span>
                    </p>
                    <p>{description(p)}</p>
                    {link(p)}
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="works-grid" ref={listRef}>
          {shown.map((p) => (
            <li key={p.key} className="works-card" tabIndex={-1}>
              <Picture img={p.image} alt={p.alt} sizes="(min-width: 1024px) 380px, (min-width: 768px) 45vw, 100vw" className="works-card-shot" />
              <h4 className="works-card-title">{p.title}</h4>
              <p className="work-meta">
                {[p.year, p.tags.join(" / "), p.role].map((m) => <span key={m}>{m}</span>)}
              </p>
              <p className="works-card-desc">{description(p)}</p>
              {link(p)}
            </li>
          ))}
        </ul>
      )}

      {moreButton && (
        <button
          type="button"
          className="btn-line works-more"
          onClick={() => {
            focusFrom.current = limit ?? PHONE_BATCH;
            setLimit((l) => (l ?? PHONE_BATCH) + PHONE_BATCH);
          }}
        >
          {t.showMore}
        </button>
      )}
    </div>
  );
}
