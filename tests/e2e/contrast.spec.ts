// E2E-05: every visible text node clears WCAG 1.4.3 against what it really
// sits on: its colour (with opacity) composited over the composited
// background chain. E2E-06: placeholders, which 1.4.3 covers too.
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, open, revealAll, type Lang, type Section } from "./helpers/page";

const lowContrastText = (page: Page, section: Section) =>
  page.evaluate((id) => {
    const qa = window.__qa;
    const out: string[] = [];
    let checked = 0;
    for (const el of qa.textHolders(document.getElementById(id)!)) {
      checked++;
      const fg = qa.parse(getComputedStyle(el).color);
      fg[3] *= qa.opacity(el);
      const g = qa.ground(el).color;
      const r = qa.ratio(qa.over(fg, g), g);
      const min = qa.isLarge(el) ? 3 : 4.5;
      if (r < min) out.push(`${qa.describe(el)} ${r.toFixed(2)}:1 (min ${min})`);
    }
    return { checked, failures: out };
  }, section);

for (const lang of ["en", "ja"] as Lang[]) {
  test.describe(`E2E-05 rendered text contrast: ${lang}`, () => {
    for (const section of SECTIONS) {
      test(section, async ({ page }) => {
        await open(page, section, lang);
        await revealAll(page, section);
        const { checked, failures } = await lowContrastText(page, section);
        expect(checked, "text nodes measured").toBeGreaterThan(2);
        expect(failures).toEqual([]);
      });
    }

    test("contact: placeholders >= 4.5:1", async ({ page }) => {
      await open(page, "contact", lang);
      const ratios = await page.locator("#contact input, #contact textarea").evaluateAll((els) =>
        els.map((el) => {
          const qa = window.__qa;
          const g = qa.ground(el).color;
          return qa.ratio(qa.over(qa.parse(getComputedStyle(el, "::placeholder").color), g), g);
        }),
      );
      expect(ratios.length).toBe(3);
      for (const r of ratios) expect(r).toBeGreaterThanOrEqual(4.5);
    });
  });
}
