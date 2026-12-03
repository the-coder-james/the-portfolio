// ST-01, ST-03: the palette in src/styles/global.css, measured against every
// pairing the components actually use (scripts/lib/contrast.mjs).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { evaluate, mix, parsePalette, ratio } from "../../scripts/lib/contrast.mjs";

const css = readFileSync(new URL("../../src/styles/global.css", import.meta.url), "utf8");
const { paper } = parsePalette(css) as { paper: Record<string, string> };
type Row = ReturnType<typeof evaluate>[number];
const describeRow = (r: Row) => `${r.label} ${r.fg} on ${r.bg}: ${Number.isNaN(r.ratio) ? "missing token" : r.ratio.toFixed(2)} (min ${r.min})`;

describe("ST-03 contrast maths", () => {
  it("matches the WCAG reference values", () => {
    expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(ratio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(ratio("#777777", "#ffffff")).toBeCloseTo(4.478, 3);
    expect(ratio("#23395b", "#23395b")).toBe(1);
  });

  it("mixes like color-mix(in srgb)", () => {
    expect(mix("#23395b", 100, "#ffffff")).toBe("#23395b");
    expect(mix("#23395b", 0, "#ffffff")).toBe("#ffffff");
    expect(mix("#000000", 50, "#ffffff")).toBe("#808080");
  });

  it("parses the :root palette", () => {
    const t = parsePalette(":root {\n --t-ink: #111111;\n --nav-h: 64px;\n --t-ghost: #1a1b1e14;\n}\n.band { --t-ink: #eeeeee; }");
    expect(t.paper).toEqual({ ink: "#111111", ghost: "#1a1b1e14" });
  });
});

describe("palette: paper", () => {
  const rows = evaluate(paper);

  it("ST-01 every pairing meets its minimum (text 4.5:1, UI 3:1)", () => {
    expect(rows).toHaveLength(25);
    expect(rows.filter((r) => !r.ok).map(describeRow)).toEqual([]);
  });

  it("the theatre band is dark and the paper light (one theme, two grounds)", () => {
    expect(ratio(paper.paper, paper.theatre)).toBeGreaterThan(15);
  });
});

it("no retired Gunpla / Destiny tokens or hardcoded white remain", () => {
  expect(css.match(/--t-(wing|brand|surface|card|code|syn)-|drafting-sheet|\.dark\b|#fff;/g) ?? []).toEqual([]);
});
