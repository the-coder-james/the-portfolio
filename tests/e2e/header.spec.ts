// E2E-30 the PC header is one row at every width, in both languages (P1-QA-01).
// E2E-31 the open phone menu is modal (P1-QA-04).
// E2E-32 without script, the phone header neither offers a dead button nor
//        covers the content (P1-QA-05).
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { open, pathOf, sectionTop, settle, type Lang } from "./helpers/page";

const LANGS: Lang[] = ["en", "ja"];

test.describe("E2E-30 the PC header is one row at every width", () => {
  test.skip(({ isMobile }) => isMobile, "widths are set explicitly");

  /** Everything that would show the bar wrapping, at the current width. */
  const measure = (page: Page) =>
    page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      // Lines an element's text is set on: one client rect per line box.
      const lines = (s: string) => {
        const r = document.createRange();
        r.selectNodeContents(document.querySelector(s)!);
        return new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
      };
      const links = [...document.querySelectorAll("#site-nav a")];
      const logo = box(".site-logo");
      const nav = box("#site-nav");
      const tools = box(".site-header-tools");
      const ul = document.querySelector<HTMLElement>("#site-nav ul")!;
      return {
        bar: document.querySelector<HTMLElement>(".site-header-bar")!.offsetHeight,
        navRows: new Set(links.map((a) => Math.round(a.getBoundingClientRect().top))).size,
        linkLines: Math.max(...links.map((_, i) => lines(`#site-nav li:nth-child(${i + 1}) a`))),
        logoLines: lines(".site-logo"),
        ctaLines: lines(".site-header-cta"),
        // Nothing overlaps or runs off the screen.
        overlap: logo.right > nav.left + 0.5 || nav.right > tools.left + 0.5 || ul.scrollWidth > ul.clientWidth,
        offscreen: tools.right > window.innerWidth,
      };
    });

  for (const lang of LANGS) {
    test(`${lang}: 768-1104px`, async ({ page }) => {
      await page.setViewportSize({ width: 768, height: 900 });
      await open(page, "home", lang);
      const bad: string[] = [];
      for (let width = 768; width <= 1104; width += 16) {
        await page.setViewportSize({ width, height: 900 });
        const m = await measure(page);
        const ok = m.bar === 64 && m.navRows === 1 && m.linkLines === 1 && m.logoLines === 1 && m.ctaLines === 1 && !m.overlap && !m.offscreen;
        if (!ok) bad.push(`${width}px ${JSON.stringify(m)}`);
      }
      expect(bad).toEqual([]);
      // The sections pad themselves against the measured bar.
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--nav-h").trim())).toBe("64px");
    });
  }
});

test.describe("E2E-31 the open phone menu is modal", () => {
  test.skip(({ isMobile }) => !isMobile, "the menu is the phone's");

  const toggle = (page: Page) => page.locator(".menu-toggle");

  async function openMenu(page: Page, lang: Lang = "en") {
    await open(page, "home", lang);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#site-nav")).toBeVisible();
  }

  for (const key of ["Tab", "Shift+Tab"] as const) {
    test(`${key} never leaves the header and the menu`, async ({ page }) => {
      await openMenu(page);
      const outside: string[] = [];
      const navStops = new Set<string>();
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press(key);
        const where = await page.evaluate(() => {
          const el = document.activeElement;
          // Past the last stop focus may rest on the document for one press.
          if (!el || el === document.body) return { name: "body", inside: true, inNav: false };
          return { name: window.__qa.describe(el), inside: !!el.closest(".site-header"), inNav: !!el.closest("#site-nav") };
        });
        if (!where.inside) outside.push(where.name);
        if (where.inNav) navStops.add(where.name);
      }
      expect(outside).toEqual([]);
      // It went round: every entry of the menu was reached.
      expect(navStops.size).toBe(5);
      await expect(page.locator("main")).toHaveJSProperty("inert", true);
      await expect(page.locator("body > footer")).toHaveJSProperty("inert", true);
    });
  }

  test("the page under it does not scroll", async ({ page }) => {
    await openMenu(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe("hidden");
    await page.mouse.move(200, 600);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    // Closed, the page scrolls again and nothing stays inert.
    await page.keyboard.press("Escape");
    await expect(toggle(page)).toBeFocused();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
  });

  test("crossing to PC width closes it, and it stays closed back on a phone", async ({ page }) => {
    await openMenu(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator(".site-header")).toHaveAttribute("data-open", "false");
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
    expect(await page.evaluate(() => document.documentElement.classList.contains("menu-open"))).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#site-nav")).toBeHidden();
  });

  test("a link closes it, releases the page and lands on its section (Japanese page)", async ({ page }) => {
    await openMenu(page, "ja");
    await page.locator("#site-nav").getByRole("link", { name: "経歴", exact: true }).click();
    await settle(page);
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("main")).toHaveJSProperty("inert", false);
    expect(Math.abs(await sectionTop(page, "journey"))).toBeLessThanOrEqual(2);
    // The next Tab starts inside the section the link went to.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("#journey, #contact"))).toBe(true);
  });
});

test.describe("E2E-32 without script on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone header");
  test.use({ javaScriptEnabled: false, contextOptions: { reducedMotion: "reduce" } });

  /** How far the visible top of an element sits below the header's bottom. */
  const clearance = (page: Page, selector: string) =>
    page.evaluate((s) => {
      const header = document.querySelector(".site-header")!.getBoundingClientRect();
      const el = document.querySelector(s)!.getBoundingClientRect();
      // A header scrolled off the top covers nothing.
      return el.top - Math.max(0, header.bottom);
    }, selector);

  for (const lang of LANGS) {
    test(`${lang}: no dead menu button, and the header covers neither the hero nor any section`, async ({ page }) => {
      await page.goto(pathOf(lang));
      await expect(page.locator(".menu-toggle")).toBeHidden();
      expect(await clearance(page, "#home h1"), "the h1 clears the header").toBeGreaterThanOrEqual(0);
      const links = page.locator("#site-nav a");
      await expect(links).toHaveCount(5);
      const hrefs = await links.evaluateAll((els) => els.map((a) => a.getAttribute("href")!));
      for (const href of hrefs) {
        await page.goto(pathOf(lang));
        const link = page.locator(`#site-nav a[href="${href}"]`);
        await expect(link).toBeVisible();
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${href}$`));
        await expect.poll(async () => Math.abs(await sectionTop(page, href.slice(1)))).toBeLessThanOrEqual(1);
        const heading = `${href} h2`;
        expect(await clearance(page, `${href} .chapter-slate`), `${href}: the slate clears the header`).toBeGreaterThanOrEqual(0);
        await expect(page.locator(heading)).toBeInViewport();
      }
    });
  }
});
