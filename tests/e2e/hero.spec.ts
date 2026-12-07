// E2E-39: the hero. It is one screen on PC down to a 640px-tall laptop
// (P2-QA-04), and its Japanese phone layout uses the full width (P2-QA-01).
// (Its frame was a screenshot until phase 4, with a sharpness check, P2-QA-02;
// it is a drawn storyboard now.)
import { expect, test } from "./helpers/fixtures";
import { open, type Lang } from "./helpers/page";

// Layout, not motion: on PC the pull-back pins the hero's content for part of
// a screen of scroll (src/motion/scenes/hero.ts), which is not its layout.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test.describe("E2E-39 the hero fits one screen on PC (P2-QA-04)", () => {
  test.skip(({ isMobile }) => isMobile, "PC heights");

  for (const lang of ["en", "ja"] as Lang[]) {
    test(`${lang}: the hero and its KPI strip end above the fold`, async ({ page }) => {
      const out: string[] = [];
      for (const [width, height] of [[1440, 900], [1366, 768], [1280, 720], [1366, 640], [1024, 768]] as const) {
        await page.setViewportSize({ width, height });
        await open(page, "home", lang);
        const m = await page.evaluate(() => ({
          hero: document.getElementById("home")!.getBoundingClientRect().height,
          kpis: document.querySelector("#home .kpi-strip")!.getBoundingClientRect().bottom,
        }));
        if (m.hero > height + 0.5) out.push(`${width}x${height}: the hero is ${Math.round(m.hero)}px tall`);
        if (m.kpis > height + 0.5) out.push(`${width}x${height}: the KPI strip ends at ${Math.round(m.kpis)}px`);
      }
      expect(out).toEqual([]);
    });
  }
});

test.describe("E2E-39 the Japanese hero on a phone uses the whole width (P2-QA-01)", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone layout");

  for (const [width, height] of [[390, 844], [360, 640]] as const) {
    test(`${width}px: copy, frame and KPI strip span the column; no number breaks`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, "home", "ja");
      const m = await page.evaluate(() => {
        const inner = document.querySelector<HTMLElement>("#home .hero-inner")!;
        const cs = getComputedStyle(inner);
        const content = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const w = (s: string) => document.querySelector(`#home ${s}`)!.getBoundingClientRect().width;
        const lines = (el: Element) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
        };
        return {
          content,
          copy: w(".hero-copy"),
          frame: w(".hero-frame"),
          kpis: w(".kpi-strip"),
          numbers: [...document.querySelectorAll("#home .kpi dd")].map((dd) => ({ text: dd.textContent, lines: lines(dd) })),
        };
      });
      for (const part of ["copy", "frame", "kpis"] as const) {
        expect(m[part], `${part} spans the content width`).toBeCloseTo(m.content, 0);
      }
      expect(m.numbers.map((n) => n.text)).toContain("2015");
      for (const n of m.numbers) expect(n.lines, `${n.text} is on one line`).toBe(1);
    });
  }
});

// P6-QA-04: the hero is read in the order it is seen (WCAG 1.3.2), the <h1>
// before the words under it. The Japanese catch is its own grid item, placed
// by grid areas: on a phone it is the first line on screen, so it is first in
// the markup too (it was last, after the copy and the frame).
test.describe("E2E-39 the hero reads in the order it is seen (P6-QA-04)", () => {
  for (const lang of ["en", "ja"] as Lang[]) {
    test(`${lang}: the h1 comes before the copy, and on a phone the markup runs top to bottom`, async ({ page, isMobile }) => {
      await open(page, "home", lang);
      const m = await page.evaluate(() => {
        const parts = [".hero-eyebrow", "h1", ".hero-lede", ".hero-copy .btn-pill", ".hero-frame", ".kpi-strip"].map(
          (s) => document.querySelector(`#home ${s}`)!,
        );
        const name = (el: Element) => (el.tagName === "H1" ? "h1" : el.className.split(" ")[0]);
        const dom = [...parts].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).map(name);
        const seen = [...parts].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map(name);
        return { dom, seen };
      });
      expect(m.dom.indexOf("h1")).toBeLessThan(m.dom.indexOf("hero-lede"));
      expect(m.dom.indexOf("h1")).toBeLessThan(m.dom.indexOf("hero-frame"));
      if (isMobile) expect(m.dom).toEqual(m.seen);
    });
  }
});
