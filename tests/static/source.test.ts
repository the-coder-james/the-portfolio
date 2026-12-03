// ST-06: the source invariants CLAUDE.md states, over the live module graph
// (files reachable from src/pages). Advisory reports (unused code, blur) live
// in `node scripts/check-source.mjs --report-unused`.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { invariants, loadSources, reachable } from "../../scripts/lib/source.mjs";

let inv: ReturnType<typeof invariants>;
let live: Set<string>;

beforeAll(async () => {
  const text = await loadSources();
  inv = invariants(text);
  live = reachable(text);
});

describe("ST-06 source invariants", () => {
  it("walks the module graph from the pages", () => {
    // Sanity: the graph must reach the islands, or every rule below is vacuous.
    expect([...live].some((f) => f.endsWith("Header.tsx"))).toBe(true);
    expect([...live].some((f) => f.endsWith("ContactForm.tsx"))).toBe(true);
    expect([...live].some((f) => f.endsWith("ja/data.json"))).toBe(true);
  });

  it("(a) no font family is named outside the @theme font tokens", () => {
    expect(inv.fontFamilyLiterals).toEqual([]);
  });

  it("(b) no client:visible island (islands hydrate before the reader reaches them)", () => {
    expect(inv.clientVisible).toEqual([]);
  });

  it("(c) no reveal branches `initial` on reduced motion (RM-01 / CR-04)", () => {
    expect(inv.reducedMotionInitial).toEqual([]);
  });

  it("(d) no font is fetched from Google's CDN", () => {
    expect(inv.fontCdn).toEqual([]);
  });

  it("(e) no backdrop-filter in live code (no glass)", () => {
    expect(inv.backdropFilter).toEqual([]);
  });

  it("(f) no hardcoded white text (labels on a fill use the palette's on-* roles)", () => {
    expect(inv.hardcodedWhite).toEqual([]);
  });

  it("(g) the comp sheet is sticky where the motion layer scrubs it: the CSS and STICKY_QUERY agree", () => {
    // P5-QA-04: two copies of one rule (global.css cannot read a JS constant,
    // and gsap.matchMedia cannot read a stylesheet).
    const js = readFileSync("src/motion/index.ts", "utf8").match(/const STICKY_QUERY = \[([\s\S]*?)\]/)![1];
    const fromJs = [...js.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((q) => q !== "(min-width: 1024px)");
    const css = readFileSync("src/styles/global.css", "utf8");
    const at = css.indexOf("html.js:not(.motion-off) .comp-sheet {\n    position: sticky;");
    const prelude = css.slice(css.lastIndexOf("@media", at), css.indexOf("{", css.lastIndexOf("@media", at)));
    const fromCss = prelude
      .replace(/^@media\s+/, "")
      .split(",")
      .map((q) => q.trim().replace("(prefers-reduced-motion: no-preference) and ", ""));
    expect(fromJs.length).toBeGreaterThan(0);
    expect(fromCss).toEqual(fromJs);
  });
});
