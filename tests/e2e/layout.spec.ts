// E2E-10: every section is responsive at every common size, in both languages
// -- nothing pans sideways, and no box cuts off or scrolls its own content
// (the page is the only vertical scroller). Runs without mobile emulation:
// Chrome's mobile layout viewport grows to fit overflowing content, which
// would hide the overflow measured.
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, go, open, type Lang, type Section } from "./helpers/page";

test.skip(({ isMobile }) => isMobile, "sizes are set explicitly in this spec");
test.use({ contextOptions: { reducedMotion: "reduce" } });

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Boxes in a section that cut off or scroll their own content vertically. */
const hiddenOverflow = (page: Page, s: Section) =>
  page.evaluate((id) => {
    const out: string[] = [];
    for (const el of document.getElementById(id)!.querySelectorAll<HTMLElement>("*")) {
      // Visually-hidden text for assistive tech is a 1px box by design.
      if (el.clientWidth <= 1 && el.clientHeight <= 1) continue;
      const oy = getComputedStyle(el).overflowY;
      if (oy === "visible" || oy === "clip") continue;
      if (el.scrollHeight > el.clientHeight + 1) out.push(`${window.__qa.describe(el)} ${oy} +${el.scrollHeight - el.clientHeight}px`);
    }
    return out;
  }, s);

const SIZES = [
  [1440, 900], [1366, 768], [1280, 720], [1024, 768], [1024, 600], [768, 1024],
  // SP: 767px and below.
  [767, 1024], [414, 896], [390, 844], [375, 667], [360, 640],
  // A phone on its side is PC-wide and very short.
  [844, 390],
] as const;

for (const lang of ["en", "ja"] as Lang[]) {
  test.describe(`E2E-10 ${lang}`, () => {
    for (const [width, height] of SIZES) {
      test(`${width}x${height}: every section fits the width and shows all of itself`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, "home", lang);
        for (const s of SECTIONS) {
          await go(page, s);
          expect(await overflowX(page), `#${s} overflow`).toBeLessThanOrEqual(0);
          expect(await hiddenOverflow(page, s), `#${s} hides content`).toEqual([]);
        }
      });
    }
  });
}

// P1-QA-06: the full Works index is one table-like list. Each row used to be
// its own grid, so a row whose link cell is wider ("No public link") shifted
// its columns against the rest. Since phase 2 every row is a <details> whose
// summary holds the columns, on fixed tracks shared by all rows.
test.describe("E2E-34 the Works index columns line up down the whole list", () => {
  for (const lang of ["en", "ja"] as Lang[]) {
    for (const width of [1440, 1024, 768]) {
      test(`${lang} ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await open(page, "works", lang);
        const lefts = await page.evaluate(() =>
          Object.fromEntries(
            ["year", "title", "tags", "role", "mark"].map((c) => [
              c,
              [...new Set([...document.querySelectorAll(`.works-row-${c}`)].map((e) => Math.round(e.getBoundingClientRect().left)))],
            ]),
          ),
        );
        // Rows with no public link are among them (their reason is in the detail).
        expect(await page.locator(".works-row .work-nolink").count()).toBeGreaterThan(0);
        for (const [col, xs] of Object.entries(lefts)) expect(xs, `${col} column x`).toHaveLength(1);
      });
    }
  }
});
