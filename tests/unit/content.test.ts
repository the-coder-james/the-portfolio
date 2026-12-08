// UT-10: the content layer (src/lib/content.ts) -- how a translation overlay
// merges, and what each language resolves to.
import { describe, expect, it } from "vitest";
import { getContent, getMirror, overlay, uniqueSites, CHAPTERS, FEATURED_COUNT } from "@/lib/content";
import projects from "@/assets/projectlist.json";

describe("overlay()", () => {
  it("merges objects key by key and ignores keys the base lacks", () => {
    expect(overlay({ a: "A", b: { c: "C", d: "D" } }, { b: { c: "シー" }, extra: 1 })).toEqual({ a: "A", b: { c: "シー", d: "D" } });
  });

  it("merges arrays of objects by index", () => {
    expect(overlay([{ t: "one", u: 1 }, { t: "two", u: 2 }], [{}, { t: "二" }])).toEqual([{ t: "one", u: 1 }, { t: "二", u: 2 }]);
  });

  it("replaces arrays of strings whole", () => {
    expect(overlay(["a", "b", "c"], ["あ"])).toEqual(["あ"]);
  });

  it("replaces a primitive only with one of the same type", () => {
    expect(overlay({ n: 1, s: "x" }, { n: "1", s: "エックス" })).toEqual({ n: 1, s: "エックス" });
  });

  it("falls back to the base when the overlay has nothing", () => {
    expect(overlay({ a: 1 }, undefined)).toEqual({ a: 1 });
    expect(overlay({ a: 1 }, null)).toEqual({ a: 1 });
  });
});

describe("getContent()", () => {
  const en = getContent("en");
  const ja = getContent("ja");

  it("counts each live address once for the sites KPI, and About says the same", () => {
    const sites = uniqueSites(projects);
    expect(sites).toBeGreaterThan(0);
    expect(sites).toBeLessThan(projects.length);
    for (const c of [en, ja]) {
      expect(c.kpis.find((k) => k.key === "sites")?.value).toBe(String(sites));
      expect(c.data.about.stats[0].value).toBe(String(sites));
    }
  });

  it("resolves every project, newest first, with names instead of ids", () => {
    expect(en.projects).toHaveLength(projects.length);
    const dates = en.projects.map((p) => p.date.split(".").map(Number)).map(([y, m, d]) => y * 10000 + m * 100 + d);
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
    expect(en.projects.every((p) => !/^\d+$/.test(p.role) && !/^\d+$/.test(p.tech))).toBe(true);
  });

  it("features eight works: the newest personal projects, then the newest client work", () => {
    const personal = en.projects.filter((p) => p.personal);
    const client = en.projects.filter((p) => !p.personal);
    expect(en.featured).toHaveLength(FEATURED_COUNT);
    expect(en.featured.map((p) => p.key)).toEqual([...personal, ...client].slice(0, FEATURED_COUNT).map((p) => p.key));
    // Newest first within each group, and no client work before a personal project.
    const firstClient = en.featured.findIndex((p) => !p.personal);
    expect(en.featured.slice(firstClient).every((p) => !p.personal)).toBe(true);
    // A project added to the data is featured without editing a list.
    expect(en.featured[0].key).toBe(personal[0].key);
    expect(ja.featured.map((p) => p.key)).toEqual(en.featured.map((p) => p.key));
  });

  it("keeps links and images from English on the Japanese page", () => {
    expect(ja.projects.map((p) => [p.key, p.siteurl, p.image.url])).toEqual(en.projects.map((p) => [p.key, p.siteurl, p.image.url]));
  });

  it("translates where the overlay says, and falls back to English elsewhere", () => {
    expect(ja.chapters.works).not.toBe(en.chapters.works);
    expect(ja.data.seo.ogImage).toBe(en.data.seo.ogImage);
    expect(ja.data.ui.language.switchToEn).toBe(en.data.ui.language.switchToEn);
  });

  it("names every chapter in both languages, and mirrors the other one", () => {
    for (const c of [en, ja]) for (const id of CHAPTERS) expect(c.chapters[id]).toBeTruthy();
    expect(getMirror("en")).toMatchObject({ lang: "ja", chapters: ja.chapters, catch: ja.data.hero.catch });
    expect(getMirror("ja")).toMatchObject({ lang: "en", chapters: en.chapters });
  });
});
