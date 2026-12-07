// E2E-AX: an automated accessibility sweep (axe-core, WCAG 2.0/2.1/2.2 A and
// AA) over the whole page, in both languages, with motion on and off, after
// every reveal has played. It finds what can be found mechanically; keyboard
// and screen-reader behaviour have their own specs (focus, header, sp,
// scenes, motion).
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, go, open, revealAll, type Lang } from "./helpers/page";

const scan = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
};

for (const motion of ["no-preference", "reduce"] as const) {
  test.describe(`motion: ${motion}`, () => {
    test.use({ contextOptions: { reducedMotion: motion } });
    for (const lang of ["en", "ja"] as Lang[]) {
      test(`AX-01 ${lang}: no WCAG A/AA violation axe can find`, async ({ page }) => {
        await open(page, "home", lang);
        for (const s of SECTIONS) await revealAll(page, s);
        await go(page, "home");
        expect(await scan(page)).toEqual([]);
      });
    }
  });
}

test.describe("with the consent banner, and the phone's menu", () => {
  test.use({ seed: { consent: null } });
  test("AX-02: the banner, and the open menu on a phone, pass too", async ({ page }, info) => {
    // From the top: below the first view the pull-back's scrub rests with
    // the hero's copy receded (it is off screen; scrolling back restores it),
    // which axe would measure.
    await open(page);
    await expect(page.locator(".cookie-banner")).toBeVisible();
    expect(await scan(page)).toEqual([]);
    if (info.project.name === "phone") {
      await page.locator(".menu-toggle").tap();
      expect(await scan(page)).toEqual([]);
    }
  });
});
