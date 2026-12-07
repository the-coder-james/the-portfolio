// E2E-SP: the phone (767px and below). The featured works are a rail to
// swipe, the filters open as a sheet from the foot of the screen, a bar under
// the thumb carries the call to action and the way back to the top, and the
// menu is a curtain with numbered chapters.
import { expect, test } from "./helpers/fixtures";
import { go, open, pathOf, settle } from "./helpers/page";

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's layout");

  test("SP-01: the featured works are a rail, frame by frame, with a counter that follows", async ({ page }) => {
    await open(page, "works");
    const rail = page.locator(".reel .featured-list");
    const shape = await rail.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { snap: cs.scrollSnapType, sideways: el.scrollWidth > el.clientWidth, down: el.scrollHeight - el.clientHeight };
    });
    expect(shape.snap).toContain("x");
    expect(shape.sideways).toBe(true);
    // Sideways only: nothing in a frame is ever cut or scrolled.
    expect(shape.down).toBeLessThanOrEqual(1);
    await expect(page.locator("[data-reel-current]")).toHaveText("01");
    await rail.evaluate((el) => {
      const third = el.querySelectorAll<HTMLElement>(".featured-item")[2];
      el.scrollTo({ left: third.offsetLeft - parseFloat(getComputedStyle(el).scrollPaddingLeft || "0"), behavior: "instant" });
    });
    await expect(page.locator("[data-reel-current]")).toHaveText("03");
    await expect(page.locator(".rail-dots li").nth(2)).toHaveAttribute("data-current", "");
    // The page itself never pans sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });

  test("SP-01: a link in a frame off to the side comes into view when focused", async ({ page }) => {
    await open(page, "works");
    // The last frame with a link: off to the right at the start.
    const a = page.locator(".reel .featured-item a.text-link").last();
    await a.focus();
    await settle(page);
    const box = await a.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, w: innerWidth };
    });
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(box.w);
  });

  test("SP-01: Tab into the peeking frame brings it whole into the rail, and the counter follows (P5-QA-01)", async ({ page }) => {
    await open(page, "works");
    const rail = page.locator(".reel .featured-list");
    // Two neighbouring frames that both have a link.
    const k = await rail.evaluate((el) => {
      const frames = [...el.querySelectorAll(":scope > .featured-item")];
      return frames.findIndex((f, i) => i > 0 && f.querySelector("a") && frames[i + 1]?.querySelector("a"));
    });
    expect(k).toBeGreaterThan(0);
    // Frame k in view, frame k+1 peeking at the right edge.
    await rail.evaluate((el, i) => {
      const f = el.querySelectorAll<HTMLElement>(":scope > .featured-item")[i];
      el.scrollTo({ left: f.offsetLeft - parseFloat(getComputedStyle(el).scrollPaddingLeft || "0"), behavior: "instant" });
    }, k);
    const no = (i: number) => String(i + 1).padStart(2, "0");
    await expect(page.locator("[data-reel-current]")).toHaveText(no(k));
    await page.locator(".reel .featured-item").nth(k).locator("a").focus();
    await settle(page);
    await page.keyboard.press("Tab");
    const next = page.locator(".reel .featured-item").nth(k + 1);
    await expect(next.locator("a")).toBeFocused();
    await settle(page);
    const at = await next.evaluate((f) => {
      const list = f.parentElement!;
      const a = f.querySelector("a")!.getBoundingClientRect();
      const r = f.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(list).scrollPaddingLeft || "0");
      return { a: [a.left, a.right], frame: Math.round(r.left - list.getBoundingClientRect().left - pad), w: innerWidth };
    });
    // The link whole on screen, its frame snapped to the rail's start.
    expect(at.a[0]).toBeGreaterThanOrEqual(0);
    expect(at.a[1]).toBeLessThanOrEqual(at.w);
    expect(Math.abs(at.frame)).toBeLessThanOrEqual(1);
    await expect(page.locator("[data-reel-current]")).toHaveText(no(k + 1));
    await expect(page.locator(".rail-dots li").nth(k + 1)).toHaveAttribute("data-current", "");
  });

  test("SP-01: a hard flick stops at the next frame (P5-QA-05)", async ({ page }) => {
    await open(page, "works");
    const stop = await page.locator(".reel .featured-item").first().evaluate((el) => getComputedStyle(el).scrollSnapStop);
    expect(stop).toBe("always");
  });

  test("SP-01: a frame's screenshot asks for its own width, not the screen's (P5-QA-09)", async ({ browser }) => {
    // A 3x phone: a frame is ~86% of the screen less the gutters, ~903 device
    // px at 390 -- the 960w file, not the 1280w one 100vw (1170) would take.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      localStorage.setItem("analytics-consent", "denied");
      sessionStorage.setItem("opening-seen", "1");
    });
    await ctx.route(/^https?:\/\/(?!localhost[:/])/, (r) => r.abort());
    const page = await ctx.newPage();
    await open(page, "works");
    // A frame whose screenshot comes in every width (a small source caps them).
    const k = await page.locator(".reel .featured-item").evaluateAll((fs) => fs.findIndex((f) => f.querySelector("source")?.getAttribute("srcset")?.includes(" 1280w")));
    expect(k).toBeGreaterThanOrEqual(0);
    await page.locator(".reel .featured-list").evaluate((el, i) => {
      const f = el.querySelectorAll<HTMLElement>(":scope > .featured-item")[i];
      el.scrollTo({ left: f.offsetLeft - parseFloat(getComputedStyle(el).scrollPaddingLeft || "0"), behavior: "instant" });
    }, k);
    const img = page.locator(".reel .featured-item").nth(k).locator("img");
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.currentSrc)).not.toBe("");
    const pick = await img.evaluate((el: HTMLImageElement) => {
      const src = el.currentSrc;
      const sets = [...el.parentElement!.querySelectorAll("source"), el].map((n) => n.getAttribute("srcset") ?? "");
      const widths = sets.flatMap((s) => s.split(",").map((c) => c.trim().split(/\s+/)));
      const hit = widths.find(([u]) => src.endsWith(u));
      return { w: hit ? parseInt(hit[1]) : 0, need: el.getBoundingClientRect().width * devicePixelRatio };
    });
    expect(pick.w).toBeGreaterThanOrEqual(pick.need);
    expect(pick.w).toBeLessThan(1280);
    await ctx.close();
  });

  test("SP-02: a filter box opens as a sheet from the foot of the screen, and Done hands focus back", async ({ page }) => {
    await open(page, "works");
    const box = page.locator(".filter-select").first();
    await box.scrollIntoViewIfNeeded();
    await box.tap();
    const sheet = page.locator(".filter-popover.is-sheet");
    await expect(sheet).toBeVisible();
    // At the foot, edge to edge, once it has slid in.
    const at = () =>
      sheet.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return { bottom: Math.round(b.bottom) - innerHeight, left: Math.round(b.left), width: Math.round(b.width) - innerWidth };
      });
    await expect.poll(at).toEqual({ bottom: 0, left: 0, width: 0 });
    await expect(page.locator(".filter-sheet-backdrop")).toBeVisible();
    // Choosing narrows the list behind it, and the sheet stays open.
    await sheet.getByRole("option").first().tap();
    await expect(page.locator(".works-chip")).toHaveCount(1);
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Done" }).tap();
    await expect(sheet).toBeHidden();
    await expect(box).toBeFocused();
  });

  test("SP-03: the bottom bar comes in past the first view, and goes back to the top", async ({ page }) => {
    await open(page);
    const bar = page.locator(".bottom-bar");
    await expect(bar).toHaveAttribute("data-shown", "false");
    expect(await bar.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    await go(page, "about");
    await expect(bar).toHaveAttribute("data-shown", "true");
    await expect(bar).toBeVisible();
    expect(await page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--bar-h")))).toBeGreaterThan(40);
    // Past the first view the call is for contact.
    await expect(bar.locator(".bottom-bar-cta")).toHaveAttribute("href", "#contact");
    await bar.getByRole("link", { name: "Back to top" }).tap();
    await settle(page);
    expect(await page.evaluate(() => Math.round(scrollY))).toBe(0);
    await expect(bar).toHaveAttribute("data-shown", "false");
  });

  test("SP-03: the bar stands aside for the menu and for a field being filled in", async ({ page }) => {
    await open(page, "about");
    const bar = page.locator(".bottom-bar");
    await expect(bar).toHaveAttribute("data-shown", "true");
    await page.locator(".menu-toggle").tap();
    await expect(bar).toHaveAttribute("data-shown", "false");
    await page.keyboard.press("Escape");
    await expect(bar).toHaveAttribute("data-shown", "true");
    await go(page, "contact");
    await page.locator("#contact input").first().focus();
    await expect(bar).toHaveAttribute("data-shown", "false");
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--bar-h"))).toBe("");
  });

  test("SP-03: the bar comes after the page in the tab order (P5-QA-06)", async ({ page }) => {
    await open(page, "about");
    const bar = page.locator(".bottom-bar");
    await expect(bar).toHaveAttribute("data-shown", "true");
    // After main and the footer, as it is the last thing on the screen.
    const after = await bar.evaluate((el) => {
      const follows = (sel: string) => !!(document.querySelector(sel)!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { main: follows("main"), footer: follows("footer") };
    });
    expect(after).toEqual({ main: true, footer: true });
    // From the top, Tab reaches the skip link and the header, then the page:
    // not the bar.
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => !!document.activeElement?.closest(".bottom-bar"))).toBe(false);
    }
  });

  test("SP-03: in Contact the bar offers no link to Contact, and back-to-top stays put (P5-QA-07)", async ({ page }) => {
    await open(page, "about");
    const bar = page.locator(".bottom-bar");
    const top = bar.locator(".bottom-bar-top");
    await expect(bar).toHaveAttribute("data-shown", "true");
    await expect(bar.locator(".bottom-bar-cta")).toBeVisible();
    const x = await top.evaluate((el) => el.getBoundingClientRect().left);
    await go(page, "contact");
    await expect(bar).toHaveAttribute("data-shown", "true");
    await expect(bar.locator(".bottom-bar-cta")).toBeHidden();
    await expect(top).toBeVisible();
    expect(await top.evaluate((el) => el.getBoundingClientRect().left)).toBe(x);
  });

  test("SP-03: the bar never comes in still offering the first view's call (P5-QA-07)", async ({ page }) => {
    await open(page);
    const bar = page.locator(".bottom-bar");
    // Scroll down in small steps: whenever the bar shows, it offers Contact.
    const seen = await page.evaluate(async () => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = new Set<string>();
      const end = document.getElementById("message")!.getBoundingClientRect().bottom + scrollY;
      for (let y = 0; y < end; y += 12) {
        window.scrollTo({ top: y, behavior: "instant" });
        await frame();
        const b = document.querySelector(".bottom-bar")!;
        if (b.getAttribute("data-shown") === "true") out.add(b.querySelector(".bottom-bar-cta")!.getAttribute("href")!);
      }
      return [...out];
    });
    expect(seen).toEqual(["#contact"]);
    await expect(bar).toHaveAttribute("data-shown", "true");
  });

  test("SP-04: Escape closes the menu even pressed the instant it opens", async ({ page }) => {
    // Preact runs a plain effect after paint: the menu's Escape listener used
    // to arrive a frame after the menu, and an Escape in between was lost (the
    // full suite caught it, twice, under load). Pressed here at the first
    // moment the toggle says the menu is open -- before any paint.
    await open(page);
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          const toggle = document.querySelector<HTMLElement>(".menu-toggle")!;
          new MutationObserver((_, mo) => {
            if (toggle.getAttribute("aria-expanded") !== "true") return;
            mo.disconnect();
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            done();
          }).observe(toggle, { attributes: true });
          toggle.click();
        }),
    );
    await expect(page.locator(".menu-toggle")).toHaveAttribute("aria-expanded", "false");
  });

  test("SP-04: the menu is a curtain over the screen, its chapters numbered like their slates", async ({ page }) => {
    await open(page);
    await page.locator(".menu-toggle").tap();
    const nav = page.locator("#site-nav");
    await expect(nav).toBeVisible();
    const cover = await nav.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"));
      return { top: Math.round(r.top - navH), bottom: Math.round(r.bottom), h: innerHeight };
    });
    expect(Math.abs(cover.top)).toBeLessThanOrEqual(1);
    expect(cover.bottom).toBe(cover.h);
    await expect(nav.locator(".nav-no").first()).toHaveText("03");
    await expect(nav.locator(".nav-no").first()).toHaveAttribute("aria-hidden", "true");
    // The number is not part of the link's name.
    await expect(nav.getByRole("link", { name: "Works", exact: true })).toBeVisible();
  });
});

// P5-QA-08: the page is laid edge to edge (viewport-fit=cover), so the
// safe-area insets are its to keep clear: nothing a reader needs sits under a
// notch or the home indicator. Chromium emulates the insets over CDP.
test.describe("phone with a notch", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's layout");
  test.use({ seed: { consent: null } });

  const INSET = { top: 0, left: 47, right: 47, bottom: 34 };

  test("the page asks for the whole screen", async ({ page }) => {
    await page.goto(pathOf("en"));
    expect(await page.locator('meta[name="viewport"]').getAttribute("content")).toContain("viewport-fit=cover");
  });

  for (const [w, h] of [[740, 360], [390, 844]] as const) {
    test(`${w}x${h}: header, banner, bar, menu and filter sheet keep clear of the insets`, async ({ page, context }) => {
      await page.setViewportSize({ width: w, height: h });
      const cdp = await context.newCDPSession(page);
      const inset = w > h ? INSET : { ...INSET, left: 0, right: 0 };
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: inset });
      await page.goto(`${pathOf("en")}#about`);
      await settle(page);
      const check = (sel: string) =>
        page.locator(sel).evaluateAll((els, i) => {
          const r = (el: Element) => {
            const b = el.getBoundingClientRect();
            return b.width === 0 || (b.left >= i.left - 0.5 && b.right <= innerWidth - i.right + 0.5 && b.bottom <= innerHeight - i.bottom + 0.5);
          };
          return els.filter((el) => !r(el)).map((el) => el.outerHTML.slice(0, 80));
        }, inset);
      // The banner's buttons and text.
      expect(await check(".cookie-banner button, .cookie-banner p")).toEqual([]);
      await page.locator(".cookie-banner").getByRole("button").first().tap();
      // The header's controls.
      expect(await check(".site-logo, .lang-switch, .menu-toggle")).toEqual([]);
      // The bar's.
      await expect(page.locator(".bottom-bar")).toHaveAttribute("data-shown", "true");
      await settle(page);
      expect(await check(".bottom-bar a")).toEqual([]);
      // The menu: its links, the last one scrolled to.
      await page.locator(".menu-toggle").tap();
      await page.locator("#site-nav").evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
      await settle(page);
      expect(await check("#site-nav a")).toEqual([]);
      await page.keyboard.press("Escape");
      // The filter sheet.
      await go(page, "works");
      const box = page.locator(".filter-select").first();
      await box.scrollIntoViewIfNeeded();
      await box.tap();
      await expect(page.locator(".filter-popover.is-sheet")).toBeVisible();
      await settle(page);
      // Its list scrolls inside it on a short screen: the list's box, and its
      // last option once scrolled to.
      await page.locator(".filter-popover.is-sheet .filter-listbox").evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
      expect(await check(".filter-popover.is-sheet .filter-listbox, .filter-popover.is-sheet [role=option]:last-child, .filter-sheet-done")).toEqual([]);
    });
  }
});

test.describe("phone with the consent banner showing", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's layout");
  test.use({ seed: { consent: null } });

  test("SP-03: the bar stands aside while the banner asks", async ({ page }) => {
    await page.goto(`${pathOf("en")}#about`);
    await expect(page.locator(".cookie-banner")).toBeVisible();
    await expect(page.locator(".bottom-bar")).toHaveAttribute("data-shown", "false");
  });

  // P5-QA-02: the banner sits over the menu (a choice there is always the
  // visitor's to make), so the menu runs on past it: every link can be
  // scrolled, or tabbed, clear of it.
  for (const lang of ["en", "ja"] as const) {
    test(`SP-04: on a short phone every menu link can be brought clear of the banner (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(`${pathOf(lang)}#about`);
      await settle(page);
      const banner = page.locator(".cookie-banner");
      await expect(banner).toBeVisible();
      await page.locator(".menu-toggle").tap();
      const nav = page.locator("#site-nav");
      await expect(nav).toBeVisible();
      await settle(page);
      const clear = (el: Element) => {
        const r = el.getBoundingClientRect();
        const b = document.querySelector(".cookie-banner")!.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.bottom <= b.top && r.top >= 0 && !!hit && el.contains(hit);
      };
      const links = nav.locator("a");
      const n = await links.count();
      // Scrolled to its end, the menu shows its last link above the banner.
      await nav.evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
      expect(await links.nth(n - 1).evaluate(clear)).toBe(true);
      // Focused, each link is brought clear of it (SC 2.4.11).
      await nav.evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
      for (let i = 0; i < n; i++) {
        await links.nth(i).focus();
        await settle(page);
        expect(await links.nth(i).evaluate(clear), `link ${i}`).toBe(true);
      }
      // The banner is still a choice the visitor can make.
      await banner.getByRole("button").first().tap();
      await expect(banner).toBeHidden();
    });
  }
});

test.describe("phone without script", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone's layout");
  test.use({ javaScriptEnabled: false });

  test("SP-01: the rail still swipes; the counter and dots, which need script, are not shown", async ({ page }) => {
    await page.goto(`${pathOf("en")}#works`);
    expect(await page.locator(".reel .featured-list").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(page.locator(".reel-counter")).toBeHidden();
    await expect(page.locator(".rail-dots")).toBeHidden();
    // Never shown without script (the header mounts it only once it runs).
    await expect(page.locator(".bottom-bar")).toBeHidden();
  });
});
