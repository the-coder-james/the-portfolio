// E2E-13 (one scrolling page and its header), E2E-14 (landing on a hash).
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, currentSection, openMenuIfNeeded, sectionTop, settle } from "./helpers/page";

/** A header nav link, opening the phone menu first when there is one. */
async function clickNav(page: Page, name: string) {
  await openMenuIfNeeded(page);
  await page.locator("#site-nav").getByRole("link", { name, exact: true }).click();
}

test.describe("E2E-13 one scrolling page", () => {
  test("every section is in the document, in order, and none clips or scrolls its content", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    const r = await page.evaluate((ids) =>
      ids.map((id) => {
        const el = document.getElementById(id)!;
        return { id, top: el.getBoundingClientRect().top + window.scrollY, height: el.getBoundingClientRect().height, overflowY: getComputedStyle(el).overflowY };
      }),
    [...SECTIONS]);
    expect(r.map((s) => s.id)).toEqual(SECTIONS);
    for (let i = 1; i < r.length; i++) expect(r[i].top, `#${r[i].id} follows #${r[i - 1].id}`).toBeGreaterThan(r[i - 1].top);
    for (const s of r) {
      expect(s.height, `#${s.id} has content`).toBeGreaterThan(100);
      expect(["visible", "clip"], `#${s.id} overflow-y`).toContain(s.overflowY);
    }
    // The hero is the first screen.
    expect(r[0].height).toBeGreaterThanOrEqual(await page.evaluate(() => window.innerHeight) - 1);
  });

  test("the nav links scroll to their section and the header follows the reader", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    expect(await currentSection(page)).toBe("home");
    for (const [name, id] of [["Works", "works"], ["About", "about"], ["Contact", "contact"]] as const) {
      await clickNav(page, name);
      await settle(page);
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      expect(Math.abs(await sectionTop(page, id)), `#${id} lands at the top`).toBeLessThanOrEqual(2);
      await expect.poll(() => currentSection(page)).toBe(id);
    }
    // Scrolling by hand moves the marker too; nothing writes to the hash.
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("method")!.offsetTop, behavior: "instant" }));
    await expect.poll(() => currentSection(page)).toBe("method");
    await expect(page).toHaveURL(/#contact$/);
    await page.locator(".site-logo").click();
    await settle(page);
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    await expect.poll(() => currentSection(page)).toBe("home");
  });

  test("a nav link on a phone closes the menu as it goes", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the menu is the phone's");
    await page.goto("#home");
    await settle(page);
    const toggle = page.locator(".menu-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#site-nav")).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#site-nav")).toBeVisible();
    // Escape closes it and hands focus back to the button.
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await clickNav(page, "Journey");
    await settle(page);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(Math.abs(await sectionTop(page, "journey"))).toBeLessThanOrEqual(2);
  });

  test("after following a nav link, the next Tab lands inside that section", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    await clickNav(page, "Contact");
    await settle(page);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("#contact"))).toBe(true);
  });

  test("back and forward return to the sections the links went to", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    await clickNav(page, "Works");
    await settle(page);
    await clickNav(page, "Contact");
    await settle(page);
    await page.goBack();
    await settle(page);
    expect(Math.abs(await sectionTop(page, "works"))).toBeLessThanOrEqual(2);
    await page.goForward();
    await settle(page);
    expect(Math.abs(await sectionTop(page, "contact"))).toBeLessThanOrEqual(2);
  });

  test("the hero's call to action goes to Works", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    await page.locator("#home a.btn-pill").click();
    await settle(page);
    expect(Math.abs(await sectionTop(page, "works"))).toBeLessThanOrEqual(2);
  });

  test("the skip link goes to the content without moving the reader off the top", async ({ page }) => {
    await page.goto("#home");
    await settle(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(0);
  });
});

test.describe("E2E-14 landing on a hash", () => {
  for (const id of SECTIONS) {
    test(`/#${id} lands with the section at the top and holds there`, async ({ page }) => {
      await page.goto(`#${id}`);
      await settle(page);
      const first = await sectionTop(page, id);
      await page.waitForTimeout(1500);
      expect(await sectionTop(page, id), "the landing position holds").toBe(first);
      expect(Math.abs(first)).toBeLessThanOrEqual(1);
      // Message has no entry in the header, so nothing there is marked current.
      await expect.poll(() => currentSection(page)).toBe(id === "message" ? null : id);
      // The section pads itself clear of the fixed header: its first line of
      // content is never behind it.
      const gap = await page.evaluate((i) => {
        const header = document.querySelector(".site-header-bar")!.getBoundingClientRect().bottom;
        const first = [...document.getElementById(i)!.querySelectorAll("h1, h2, p")]
          .find((n) => !n.closest("[aria-hidden='true'], [hidden]") && n.getBoundingClientRect().height)!;
        return first.getBoundingClientRect().top - header;
      }, id);
      expect(gap, "first content clears the header").toBeGreaterThanOrEqual(0);
    });
  }

  for (const [legacy, id] of [["#projects", "works"], ["#skills", "about"], ["#experience", "journey"]] as const) {
    test(`${legacy} from the previous site resolves to #${id} without adding a history entry`, async ({ page }) => {
      await page.addInitScript(() => {
        (window as unknown as { __qaHistory: number }).__qaHistory = history.length;
      });
      await page.goto(legacy);
      await settle(page);
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      expect(Math.abs(await sectionTop(page, id))).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => history.length)).toBe(
        await page.evaluate(() => (window as unknown as { __qaHistory: number }).__qaHistory),
      );
    });
  }

  // P6-QA-07: the browser's own fragment scroll runs before any island, and
  // html's smooth scroll-behavior applied to it: with the header hydrating
  // late (a slow phone) the page glided through every section on its way
  // down, and a scene built mid-glide could keep that place. It jumps.
  test("with the header late, the landing jumps to the section and never glides", async ({ page }) => {
    // Only the header's chunk is late: the rest of the page (the motion
    // module, its scenes) starts on time, around the browser's own landing.
    await page.route(/\/_astro\/Header\.[^/]+\.js$/, async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue().catch(() => {});
    });
    await page.addInitScript(() => {
      const ys: number[] = [];
      (window as unknown as { __qaEarlyYs: number[] }).__qaEarlyYs = ys;
      addEventListener("scroll", () => {
        if (document.querySelector("astro-island[ssr] .site-header")) ys.push(Math.round(scrollY));
      });
    });
    await page.goto("#journey");
    await settle(page);
    const ys = await page.evaluate(() => (window as unknown as { __qaEarlyYs: number[] }).__qaEarlyYs);
    expect(ys.length, "the browser placed the page before the header hydrated").toBeGreaterThan(0);
    // A jump is one position (two, should late layout move the section); a
    // glide passes through many on the way down.
    expect(new Set(ys).size, `positions before hydration: ${ys.slice(0, 12).join(", ")}`).toBeLessThanOrEqual(2);
    expect(Math.abs(await sectionTop(page, "journey"))).toBeLessThanOrEqual(1);
  });

  // The jump above holds scroll-behavior at auto as the page loads, and
  // ScrollTrigger reads it once: had it read auto, every later refresh (a
  // scene re-fitted as the room it has changes) measured mid-glide and left
  // the reader 2,000px short of the section they were on.
  test("after a landing on a hash, a scene's re-fit keeps the reader on the section", async ({ page, isMobile }) => {
    test.skip(isMobile, "the pinned scenes are PC's");
    await page.goto("#contact");
    await settle(page);
    expect(Math.abs(await sectionTop(page, "contact"))).toBeLessThanOrEqual(1);
    // The room the scenes have changed (as when the banner comes or goes):
    // each re-checks its fit, tearing down and rebuilding (scene.ts).
    await page.evaluate(() => document.documentElement.style.setProperty("--banner-h", "0px"));
    await page.waitForTimeout(400);
    await settle(page);
    expect(Math.abs(await sectionTop(page, "contact"))).toBeLessThanOrEqual(1);
  });

  test("an unknown hash is left alone at the top of the page", async ({ page }) => {
    await page.goto("#bogus");
    await settle(page);
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    expect(await currentSection(page)).toBe("home");
  });

  test("landing on a hash leaves the first Tab at the top of the document (WCAG 2.4.3)", async ({ page }) => {
    await page.goto("#contact");
    await settle(page);
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
  });
});
