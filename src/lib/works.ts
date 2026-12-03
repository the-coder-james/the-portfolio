/**
 * Narrowing the Works index: the search and the three filter boxes.
 *
 * Pure functions, shared by the WorksIndex island and its unit tests.
 *
 * Within a box the chosen values are alternatives (WordPress *or* Welcart);
 * across boxes they narrow (that platform *and* that role). It is the only
 * reading under which adding a value never empties a list the reader is
 * widening, and adding a box never widens one they are narrowing.
 */

export const FACETS = ["tags", "role", "provider"] as const;
export type Facet = (typeof FACETS)[number];
export type Selection = Record<Facet, string[]>;

export const NO_SELECTION: Selection = { tags: [], role: [], provider: [] };

/** What filtering needs from a project: its ids per facet and its text. */
export interface Filterable {
  title: string;
  description: string;
  ids: Record<Facet, string[]>;
}

/** Lower-cased, trimmed search text; empty means "no search". */
export const normalise = (q: string) => q.trim().toLowerCase();

/**
 * Does a project pass the search and every box but `skip`? Search matches the
 * title and the description, case-insensitively.
 */
export function passes(p: Filterable, query: string, sel: Selection, skip?: Facet): boolean {
  for (const f of FACETS) {
    if (f === skip || sel[f].length === 0) continue;
    if (!p.ids[f].some((v) => sel[f].includes(v))) return false;
  }
  const q = normalise(query);
  return !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
}

export const filterWorks = <T extends Filterable>(items: T[], query: string, sel: Selection) =>
  items.filter((p) => passes(p, query, sel));

/**
 * How many projects each option of a box would show, counted against the
 * search and the *other* boxes, never its own: counting against its own
 * selection would read 0 on every option but the chosen ones, which says
 * nothing about what picking another would add.
 */
export function optionCounts(items: Filterable[], query: string, sel: Selection, facet: Facet, ids: string[]): Record<string, number> {
  const base = items.filter((p) => passes(p, query, sel, facet));
  return Object.fromEntries(ids.map((id) => [id, base.filter((p) => p.ids[facet].includes(id)).length]));
}

/**
 * Does a project's link go to its source code rather than a site? A github.com
 * repository is labelled "View on GitHub", not "Visit site" (P2-QA-10). A
 * GitHub Pages site (*.github.io) is a site.
 */
export function isCodeLink(url: string | null): boolean {
  if (!url) return false;
  try {
    return new URL(url).hostname.replace(/^www\./, "") === "github.com";
  } catch {
    return false;
  }
}
