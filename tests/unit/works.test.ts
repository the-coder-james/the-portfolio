// UT-11: narrowing the Works index (src/lib/works.ts): OR within a box, AND
// across boxes, search over title and description, and option counts taken
// against everything but the option's own box.
import { describe, expect, it } from "vitest";
import { NO_SELECTION, filterWorks, isCodeLink, optionCounts, passes, type Filterable, type Selection } from "@/lib/works";
import { getContent } from "@/lib/content";

const item = (title: string, description: string, tags: string[], role: string, provider: string): Filterable => ({
  title,
  description,
  ids: { tags, role: [role], provider: [provider] },
});

const ITEMS = [
  item("Alpha", "A corporate site", ["wp"], "lead", "co"),
  item("Beta", "An online shop", ["eccube"], "dev", "co"),
  item("Gamma", "A shop on WordPress", ["wp", "welcart"], "dev", "me"),
  item("Delta", "An app", ["swift"], "lead", "me"),
];
const sel = (s: Partial<Selection>): Selection => ({ ...NO_SELECTION, ...s });
const titles = (xs: Filterable[]) => xs.map((x) => x.title);

describe("filterWorks()", () => {
  it("no search and no filters keeps everything", () => {
    expect(filterWorks(ITEMS, "", NO_SELECTION)).toHaveLength(4);
  });

  it("search matches titles and descriptions, case-insensitively, trimmed", () => {
    expect(titles(filterWorks(ITEMS, "  SHOP ", NO_SELECTION))).toEqual(["Beta", "Gamma"]);
    expect(titles(filterWorks(ITEMS, "delta", NO_SELECTION))).toEqual(["Delta"]);
  });

  it("values within one box are alternatives (OR)", () => {
    expect(titles(filterWorks(ITEMS, "", sel({ tags: ["wp"] })))).toEqual(["Alpha", "Gamma"]);
    expect(titles(filterWorks(ITEMS, "", sel({ tags: ["wp", "swift"] })))).toEqual(["Alpha", "Gamma", "Delta"]);
  });

  it("boxes narrow each other (AND), and so does the search", () => {
    expect(titles(filterWorks(ITEMS, "", sel({ tags: ["wp", "swift"], role: ["lead"] })))).toEqual(["Alpha", "Delta"]);
    expect(titles(filterWorks(ITEMS, "app", sel({ tags: ["wp", "swift"], role: ["lead"] })))).toEqual(["Delta"]);
  });

  it("passes() can skip one box", () => {
    expect(passes(ITEMS[1], "", sel({ tags: ["wp"] }), "tags")).toBe(true);
    expect(passes(ITEMS[1], "", sel({ tags: ["wp"] }))).toBe(false);
  });
});

describe("optionCounts()", () => {
  it("counts each option against the search and the other boxes, never its own", () => {
    const s = sel({ tags: ["wp"], role: ["dev"] });
    // Tags, ignoring the chosen tag but keeping role=dev: Beta and Gamma.
    expect(optionCounts(ITEMS, "", s, "tags", ["wp", "eccube", "welcart", "swift"])).toEqual({ wp: 1, eccube: 1, welcart: 1, swift: 0 });
    // Roles, ignoring role but keeping tag=wp: Alpha (lead) and Gamma (dev).
    expect(optionCounts(ITEMS, "", s, "role", ["lead", "dev"])).toEqual({ lead: 1, dev: 1 });
  });

  it("takes the search into account", () => {
    expect(optionCounts(ITEMS, "shop", NO_SELECTION, "provider", ["co", "me"])).toEqual({ co: 1, me: 1 });
  });
});

describe("isCodeLink() (P2-QA-10)", () => {
  it("is true for a github.com repository, and only for that", () => {
    expect(isCodeLink("https://github.com/the-coder-james/the-usage-monitor")).toBe(true);
    expect(isCodeLink("https://www.github.com/a/b")).toBe(true);
    // A GitHub Pages site is a site.
    expect(isCodeLink("https://the-coder-james.github.io/the-portfolio/")).toBe(false);
    expect(isCodeLink("https://example.com/github.com")).toBe(false);
    expect(isCodeLink(null)).toBe(false);
    expect(isCodeLink("not a url")).toBe(false);
  });
});

describe("the real data", () => {
  for (const lang of ["en", "ja"] as const) {
    it(`${lang}: every project has a unique key, and every filter option is used`, () => {
      const c = getContent(lang);
      expect(new Set(c.projects.map((p) => p.key)).size).toBe(c.projects.length);
      for (const [facet, options] of Object.entries(c.facets) as [keyof Selection, { id: string }[]][]) {
        const counts = optionCounts(c.projects, "", NO_SELECTION, facet, options.map((o) => o.id));
        expect(Object.values(counts).every((n) => n > 0), facet).toBe(true);
      }
    });
  }
});
