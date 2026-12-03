// E2E-17 typography, E2E-18 console errors, E2E-19 hydration, E2E-20 no-JS,
// E2E-23 the 404 page.
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, go, open, pathOf, settle, type Lang } from "./helpers/page";

const family = (page: import("@playwright/test").Page, sel: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    return el ? getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "").trim() : null;
  }, sel);

test.describe("E2E-17 self-hosted type, per language", () => {
  test.skip(({ isMobile }) => isMobile, "type does not depend on the viewport");

  test("English: Plex for body, Cormorant for display, Plex Mono for labels", async ({ page }) => {
    await open(page, "home", "en");
    expect(await family(page, "body")).toBe("IBM Plex Sans Variable");
    expect(await family(page, "#home h1")).toBe("Cormorant Garamond");
    expect(await family(page, ".hero-eyebrow")).toBe("IBM Plex Mono");
    expect(
      await page.evaluate(() => ['500 16px "Cormorant Garamond"', '400 16px "IBM Plex Sans Variable"', '400 16px "IBM Plex Mono"'].map((f) => document.fonts.check(f))),
    ).toEqual([true, true, true]);
  });

  test("Japanese: Noto Sans JP for body, Shippori Mincho B1 behind the Latin display face", async ({ page }) => {
    await open(page, "home", "ja");
    expect(await family(page, "body")).toBe("Noto Sans JP");
    // Latin first, as Japanese typesetting does: kana and kanji fall through.
    const h1 = await page.evaluate(() => getComputedStyle(document.querySelector("#home h1")!).fontFamily);
    expect(h1).toMatch(/^"?Cormorant Garamond"?,\s*"?Shippori Mincho B1"?/);
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")));
    expect(loaded).toEqual(expect.arrayContaining(["Shippori Mincho B1", "Noto Sans JP"]));
    // No CDN request: the network fixture fails the test on any external request.
  });
});

test.describe("E2E-18 no console errors", () => {
  for (const lang of ["en", "ja"] as Lang[]) {
    test(`${lang}: full traversal`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(`console: ${m.text()}`);
      });
      await open(page, "home", lang);
      for (const s of SECTIONS) await go(page, s);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
      await settle(page);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("E2E-19 every island hydrates, below the fold included", () => {
  test("no island is left server-rendered", async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => ({
      islands: document.querySelectorAll("astro-island").length,
      pending: [...document.querySelectorAll("astro-island[ssr]")].map((i) => i.getAttribute("component-url")),
      belowTheFold: document.querySelectorAll("#contact astro-island, footer astro-island").length,
    }));
    // Header, Works index, contact form, cookie settings, cookie banner.
    expect(r.islands).toBe(5);
    expect(r.pending).toEqual([]);
    // client:idle, never client:visible: they hydrate before the reader arrives.
    expect(r.belowTheFold).toBe(2);
  });
});

test.describe("E2E-20 without JavaScript the page still reads", () => {
  test.use({ javaScriptEnabled: false });

  for (const lang of ["en", "ja"] as Lang[]) {
    test(`${lang}: every section's text is visible, and so is every nav link`, async ({ page }) => {
      await page.goto(pathOf(lang));
      const r = await page.evaluate((ids) => {
        const eff = (n: Element | null) => {
          let o = 1;
          for (; n && n !== document.documentElement; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
          return o;
        };
        const dim: string[] = [];
        for (const id of ids) {
          const w = document.createTreeWalker(document.getElementById(id)!, NodeFilter.SHOW_TEXT);
          for (let t = w.nextNode(); t; t = w.nextNode()) {
            const el = t.parentElement;
            if (!t.textContent?.trim() || !el || el.closest("[aria-hidden='true']")) continue;
            if (el.getBoundingClientRect().width && eff(el) < 0.99) dim.push(`${id}: ${t.textContent.trim().slice(0, 30)}`);
          }
        }
        // The phone menu cannot open without script, so its links must show.
        const links = [...document.querySelectorAll(".site-nav a")].map((a) => {
          const b = a.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && getComputedStyle(a).visibility !== "hidden";
        });
        return { dim, links };
      }, ["home", "message", "works", "method", "about", "journey", "contact"]);
      expect(r.dim).toEqual([]);
      expect(r.links.length).toBe(5);
      expect(r.links.every(Boolean)).toBe(true);
    });
  }
});

test.describe("E2E-23 the 404 page", () => {
  test.skip(({ isMobile }) => isMobile, "desktop is enough");
  test("is a real 404, noindex, and leads back to both pages", async ({ page }) => {
    const res = await page.goto("does-not-exist");
    expect(res?.status()).toBe(404);
    await settle(page);
    await expect(page.locator("h1")).toHaveText(/doesn.t exist/i);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator(".page-404-links a").first()).toHaveAttribute("href", "/the-portfolio/");
    await expect(page.locator(".page-404-links a").last()).toHaveAttribute("href", "/the-portfolio/ja/");
  });
});

// P1-QA-08: each Method step's one-word label sits above its title. Inside
// the <h3> it doubled the heading's name ("Read Read the comp").
test.describe("E2E-37 the Method step headings read once", () => {
  test.skip(({ isMobile }) => isMobile, "markup does not depend on the viewport");

  test("English and Japanese", async ({ page }) => {
    await open(page, "method", "en");
    const en = page.locator("#method h3");
    await expect(en).toHaveCount(4);
    for (const [i, name] of ["Read the comp", "Structure it", "Build it faithfully", "Verify and ship"].entries()) {
      await expect(en.nth(i)).toHaveAccessibleName(name);
    }
    // The label is still printed, outside the heading.
    await expect(page.locator("#method .method-step-label").first()).toHaveText("Read");
    await expect(page.locator("#method .method-step-label").first()).toBeVisible();

    await open(page, "method", "ja");
    const ja = await page.locator("#method .method-step").evaluateAll((steps) =>
      steps.map((s) => ({ label: s.querySelector(".method-step-label")?.textContent ?? "", inHeading: !!s.querySelector("h3 .method-step-label") })),
    );
    expect(ja).toHaveLength(4);
    expect(ja.every((s) => s.label && !s.inHeading)).toBe(true);
    await expect(page.locator("#method h3").first()).toHaveAccessibleName("カンプを読み解く");
  });
});
