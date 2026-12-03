// E2E-39: the hero. It is one screen on PC down to a 640px-tall laptop
// (P2-QA-04), its Japanese phone layout uses the full width (P2-QA-01), and
// its screenshot -- the only eager image -- is never painted larger than the
// file the browser chose (P2-QA-02).
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { open, type Lang } from "./helpers/page";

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

/**
 * The hero image's file width against the width it is painted at. The image
 * covers its box, so it is painted at max(box width, box height x its aspect
 * ratio), in device pixels.
 */
const heroSharpness = (page: Page) =>
  page.evaluate(async () => {
    const img = document.querySelector<HTMLImageElement>("#home .hero-frame img")!;
    if (!img.complete) await new Promise((r) => img.addEventListener("load", r, { once: true }));
    // naturalWidth is density-corrected by the srcset; load the chosen file
    // on its own for its real size.
    const file = new Image();
    file.src = img.currentSrc;
    await file.decode();
    const box = img.getBoundingClientRect();
    const painted = Math.max(box.width, (box.height * file.naturalWidth) / file.naturalHeight) * devicePixelRatio;
    return { src: img.currentSrc.split("/").pop(), file: file.naturalWidth, painted: Math.round(painted) };
  });

for (const [width, height, dpr] of [[1280, 720, 1], [1024, 768, 1], [1440, 900, 1], [1440, 900, 2]] as const) {
  test.describe(`E2E-39 the hero image at ${width}x${height}@${dpr}x (P2-QA-02)`, () => {
    test.skip(({ isMobile }) => isMobile, "PC sizes");
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr });

    test("the chosen file is at least as wide as the image is painted", async ({ page }) => {
      await open(page, "home");
      const s = await heroSharpness(page);
      expect(s.file, `${s.src} is ${s.file}px wide, painted at ${s.painted} device px`).toBeGreaterThanOrEqual(s.painted);
    });
  });
}
