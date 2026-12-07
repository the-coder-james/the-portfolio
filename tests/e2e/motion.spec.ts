// E2E-MO: the motion layer (src/motion). Reveals play once and leave the
// server's markup exactly as it was; nothing is ever hidden without script,
// with reduced motion, or when the module fails to arrive; Lenis runs only on
// a PC with a fine pointer and never fights a scroll the browser makes.
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { SECTIONS, go, open, pathOf, revealAll, sectionTop, settle, type Lang } from "./helpers/page";

/** Every reveal, with what would keep it from showing as served. */
const revealState = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-reveal]")].map((el) => {
      const cs = getComputedStyle(el);
      return {
        what: `${el.tagName.toLowerCase()}.${el.className || el.dataset.reveal}`,
        revealed: el.hasAttribute("data-revealed"),
        opacity: cs.opacity,
        transform: cs.transform,
        clipPath: cs.clipPath,
        filter: cs.filter,
        inline: el.getAttribute("style") ?? "",
      };
    }),
  );

const asServed = (r: Awaited<ReturnType<typeof revealState>>[number]) =>
  r.opacity === "1" && r.clipPath === "none" && r.filter === "none" && r.inline === "";

for (const lang of ["en", "ja"] as Lang[]) {
  test(`MO-01 ${lang}: every reveal plays, and ends exactly as served`, async ({ page }) => {
    await open(page, "home", lang);
    for (const s of SECTIONS) await revealAll(page, s);
    const states = await revealState(page);
    expect(states.length).toBeGreaterThan(30);
    expect(states.filter((r) => !r.revealed || !asServed(r))).toEqual([]);
    // A count leaves the server's text, not its running digits.
    expect(await page.locator(".count-figure").count()).toBe(0);
  });
}

test("MO-02: a reveal below the fold waits, hidden, until it arrives", async ({ page }) => {
  await open(page);
  const sig = page.locator("#about .signature");
  expect(await sig.getAttribute("data-revealed")).toBeNull();
  expect(await sig.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await revealAll(page, "about");
  await expect(sig).toHaveAttribute("data-revealed", "");
  expect(await sig.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("MO-03: a running count never tells assistive technology a wrong figure", async ({ page }) => {
  await open(page);
  const stat = page.locator(".about-stats dd").first();
  const served = (await stat.textContent())!.trim();
  // Bring the stats in and catch the count mid-run.
  await stat.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.locator(".about-stats .count-figure").first().waitFor({ state: "attached" });
  const mid = await stat.evaluate((el) => ({
    figureHidden: el.querySelector(".count-figure")?.getAttribute("aria-hidden"),
    sr: el.querySelector(".sr-only")?.textContent,
  }));
  expect(mid).toEqual({ figureHidden: "true", sr: served });
  await expect(stat).toHaveAttribute("data-revealed", "");
  expect(await stat.evaluate((el) => el.innerHTML)).toBe(served);
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const lang of ["en", "ja"] as Lang[]) {
    test(`MO-04 ${lang}: nothing is hidden, nothing moves, no smooth scroll`, async ({ page }) => {
      await open(page, "home", lang);
      expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe("reduced");
      expect(await page.evaluate(() => document.documentElement.classList.contains("lenis"))).toBe(false);
      // Without scrolling a pixel, every reveal on the page is as served.
      const states = await revealState(page);
      expect(states.filter((r) => !asServed(r))).toEqual([]);
      const scrubs = await page.evaluate(() => ({
        rail: getComputedStyle(document.querySelector(".journey-list")!, "::before").transform,
        drift: [...document.querySelectorAll<HTMLElement>(".message-row")].map((r) => r.style.getPropertyValue("--drift")),
      }));
      // The rail at full length: scaleY(1).
      expect(scrubs.rail).toBe("matrix(1, 0, 0, 1, 0, 0)");
      expect(scrubs.drift).toEqual(["", "", ""]);
    });
  }
});

test.describe("no script", () => {
  test.use({ javaScriptEnabled: false });

  test("MO-05: every reveal shows, and the timecode is not there", async ({ page }) => {
    await page.goto(pathOf("en"));
    const states = await revealState(page);
    expect(states.length).toBeGreaterThan(30);
    expect(states.filter((r) => r.opacity !== "1")).toEqual([]);
    await expect(page.locator(".timecode")).toBeHidden();
  });
});

/** Watch for html.motion-off from the first moment, and note when it came. */
const timeMotionOff = (page: Page) =>
  page.addInitScript(() => {
    const t = setInterval(() => {
      if (!document.documentElement?.classList.contains("motion-off")) return;
      (window as unknown as { __motionOffAt: number }).__motionOffAt = performance.now();
      clearInterval(t);
    }, 10);
  });

test("MO-06: if the motion module fails to load, the page shows as served at once", async ({ page }) => {
  // P3-QA-06: a failed chunk used to leave every reveal hidden for the whole
  // 3s timer. Its load error now gives up on it there and then.
  await timeMotionOff(page);
  await page.route(/layout\.astro_astro_type_script[^/]*\.js$/, (route) => route.abort());
  await page.goto(pathOf("en"));
  await page.waitForFunction(() => document.documentElement.classList.contains("motion-off"), null, { timeout: 5_000 });
  expect(await page.evaluate(() => (window as unknown as { __motionOffAt: number }).__motionOffAt)).toBeLessThan(2_000);
  const states = await revealState(page);
  expect(states.filter((r) => r.opacity !== "1")).toEqual([]);
  await expect(page.locator(".timecode")).toBeHidden();
});

test("MO-06b: a module that is only slow gets 3s, then arrives late and changes nothing", async ({ page }) => {
  await timeMotionOff(page);
  await page.route(/layout\.astro_astro_type_script[^/]*\.js$/, async (route) => {
    await new Promise((r) => setTimeout(r, 4_000));
    await route.continue();
  });
  await page.goto(pathOf("en"), { waitUntil: "commit" });
  await page.waitForFunction(() => document.documentElement.dataset.motion === "late", null, { timeout: 10_000 });
  expect(await page.evaluate(() => (window as unknown as { __motionOffAt: number }).__motionOffAt)).toBeGreaterThanOrEqual(3_000);
  const states = await revealState(page);
  expect(states.filter((r) => r.opacity !== "1")).toEqual([]);
});

test("MO-07: the timecode reads the scroll on PC, and is decoration", async ({ page }, info) => {
  await open(page);
  const tc = page.locator(".timecode");
  if (info.project.name === "phone") {
    await expect(tc).toBeHidden();
    return;
  }
  await expect(tc).toBeVisible();
  await expect(tc).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("[data-timecode]")).toHaveText("00:00:00:00");
  await go(page, "works");
  await expect(page.locator("[data-timecode]")).not.toHaveText("00:00:00:00");
  expect(await tc.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
});

test("MO-08: the Journey rail draws as the stages are read", async ({ page }) => {
  await open(page);
  const draw = () => page.evaluate(() => Number(getComputedStyle(document.querySelector(".journey-list")!).getPropertyValue("--rail-draw")));
  const isStrip = await page.locator(".strip.is-strip").count();
  if (!isStrip) {
    // The vertical rail (a phone): undrawn until the stages are reached.
    expect(await draw()).toBe(0);
  } else {
    // The film strip (PC): drawn to the screen's edge at the start, short
    // of its full length.
    expect(await draw()).toBeLessThan(1);
  }
  await revealAll(page, "journey");
  // Past the stages (and the strip's pin): the rail is drawn in full.
  await page.evaluate(() => {
    const contact = document.getElementById("contact")!;
    window.scrollTo({ top: contact.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  });
  await expect.poll(draw).toBeCloseTo(1, 2);
});

test.describe("Lenis", () => {
  test("MO-09: smooth wheel scrolling on PC only; a phone never loads it", async ({ page }, info) => {
    const lenisChunk: string[] = [];
    page.on("request", (r) => /\/lenis\.[^/]*\.js$/.test(r.url()) && lenisChunk.push(r.url()));
    await open(page);
    const on = await page.evaluate(() => document.documentElement.classList.contains("lenis"));
    if (info.project.name === "phone") {
      expect(on).toBe(false);
      expect(lenisChunk).toEqual([]);
    } else {
      expect(on).toBe(true);
    }
  });

  test("MO-10: a header link clicked mid-glide lands its section at the top", async ({ page }, info) => {
    test.skip(info.project.name === "phone", "Lenis is PC only");
    await open(page);
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(80);
    await page.locator(".site-nav a[href='#journey']").click();
    await settle(page);
    expect(Math.abs(await sectionTop(page, "journey"))).toBe(0);
    expect(new URL(page.url()).hash).toBe("#journey");
  });

  test("MO-11: a key pressed mid-glide moves the page, not the glide", async ({ page }, info) => {
    test.skip(info.project.name === "phone", "Lenis is PC only");
    await open(page);
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(80);
    await page.keyboard.press("End");
    await settle(page);
    const { y, max } = await page.evaluate(() => ({ y: Math.round(scrollY), max: document.documentElement.scrollHeight - innerHeight }));
    expect(y).toBeGreaterThanOrEqual(max - 1);
  });
});

/**
 * A per-frame record of what the reveals paint while they play, from the
 * first frame of the page: how far below its own box each rise is painted
 * (in em), what the signature's strokes show, and how a stat with no number
 * in it arrives.
 */
type Frames = {
  rise: Record<string, number>;
  sig: { shown: boolean; offset: number }[][];
  symbol: string[];
};
const recordFrames = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __frames: Frames };
    w.__frames = { rise: {}, sig: [], symbol: [] };
    const px = (v: string, h: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * h : parseFloat(v));
    const frame = () => {
      for (const el of document.querySelectorAll<HTMLElement>("[data-revealing]")) {
        const cs = getComputedStyle(el);
        const inset = /^inset\((.*)\)$/.exec(cs.clipPath)?.[1].trim().split(/\s+/);
        if (!inset) continue;
        // The lowest painted line, against the box's bottom: the element's
        // content (its box, moved by its translate) cut by the clip's bottom.
        const h = el.offsetHeight;
        const bottomInset = px(inset[2] ?? inset[0], h);
        const ty = cs.transform === "none" ? 0 : new DOMMatrix(cs.transform).m42;
        const below = (Math.min(h - bottomInset, h) + ty - h) / parseFloat(cs.fontSize);
        const key = `${el.tagName.toLowerCase()}.${el.className}`;
        w.__frames.rise[key] = Math.max(w.__frames.rise[key] ?? -Infinity, below);
      }
      const sig = document.querySelector<HTMLElement>(".signature[data-revealing]");
      if (sig) {
        const on = getComputedStyle(sig).opacity !== "0";
        w.__frames.sig.push(
          [...sig.querySelectorAll("path")].map((s) => ({
            shown: on && getComputedStyle(s).visibility !== "hidden",
            offset: parseFloat(getComputedStyle(s).strokeDashoffset) || 0,
          })),
        );
      }
      for (const dd of document.querySelectorAll<HTMLElement>(".about-stats dd[data-revealing]")) {
        if (!/\d/.test(dd.textContent ?? "")) w.__frames.symbol.push(getComputedStyle(dd).transform);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
const framesOf = (page: Page) => page.evaluate(() => (window as unknown as { __frames: Frames }).__frames);

/** RISE_BLEED in src/motion/primitives.ts: how far a rise's mask reaches past its box. */
const RISE_BLEED_EM = 0.3;

test("MO-12: a rise is painted only inside its own box, however many lines it holds", async ({ page }) => {
  // P3-QA-01: the three-line hero h1 and the two-line Contact headline were
  // drawn over the paragraph under them while they rose. (Since phase 6 the
  // hero's catch shows from the first paint, never rising: it is the page's
  // LCP. The Contact headline and Method's headline still rise.)
  await recordFrames(page);
  await open(page);
  await revealAll(page, "contact");
  const { rise } = await framesOf(page);
  expect(Object.keys(rise)).toEqual(expect.arrayContaining(["p.method-headline", "p.contact-headline"]));
  expect(Object.keys(rise)).not.toContain("h1.hero-catch");
  const over = Object.entries(rise).filter(([, below]) => below > RISE_BLEED_EM + 0.01);
  expect(over).toEqual([]);
});

test("MO-13: each signature stroke stays hidden until the pen reaches it", async ({ page }) => {
  // P3-QA-02: round caps showed a dot where every waiting stroke starts, and
  // the closing dot whole, for the entire draw.
  await recordFrames(page);
  await open(page);
  await revealAll(page, "about");
  const { sig } = await framesOf(page);
  expect(sig.length).toBeGreaterThan(10);
  const early = sig.flatMap((strokes, f) =>
    strokes.flatMap((s, i) => (i > 0 && s.shown && strokes[i - 1].offset > 0.5 ? [`frame ${f}: stroke ${i + 1} before stroke ${i} ended`] : [])),
  );
  expect(early).toEqual([]);
});

test("MO-14: a stat with no number to count rises instead of popping in", async ({ page }) => {
  // P3-QA-05: the About "∞" appeared at once beside the counting figures.
  await recordFrames(page);
  await open(page);
  await revealAll(page, "about");
  const { symbol } = await framesOf(page);
  expect(symbol.filter((t) => t !== "none").length).toBeGreaterThan(0);
});

test("MO-15: print shows every reveal as served, and not the timecode", async ({ page }) => {
  // P3-QA-04: printing before scrolling dropped every reveal not yet played.
  await open(page);
  await page.emulateMedia({ media: "print" });
  const states = await revealState(page);
  const blank = states.filter((r) => r.opacity !== "1" || r.clipPath !== "none" || r.filter !== "none");
  expect(blank).toEqual([]);
  const moved = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-reveal="rise"], [data-reveal="count"]')]
      .filter((el) => getComputedStyle(el).transform !== "none")
      .map((el) => el.className || el.textContent),
  );
  expect(moved).toEqual([]);
  const strokes = await page.evaluate(() =>
    [...document.querySelectorAll(".signature path")].map((s) => {
      const cs = getComputedStyle(s);
      return `${cs.visibility} ${cs.strokeDasharray} ${cs.strokeDashoffset}`;
    }),
  );
  expect(new Set(strokes)).toEqual(new Set(["visible none 0px"]));
  await expect(page.locator(".timecode")).toBeHidden();
});

test("MO-16: a text field tabbed to lands inside its scroll margins", async ({ page }, info) => {
  // P3-QA-03: with smooth scrolling, a field whose caret was just below the
  // fold stopped there (Chrome's caret reveal cut the focus scroll short):
  // the Works search ended 12px below the fold at 1024x768.
  test.skip(info.project.name === "phone", "keyboard focus on PC");
  await page.setViewportSize({ width: 1024, height: 768 });
  await open(page);
  for (const id of ["works-search", "contact-name", "contact-message"]) {
    // The control before it focused without a scroll; then the field's
    // bottom 18px below the fold, its caret just under it; then Tab. Focus
    // first: the control before the Works search is the reel's last link,
    // and focusing it runs the reel to its frame (src/motion/scenes/reel.ts).
    await page.evaluate((id) => {
      const field = document.getElementById(id)!;
      const stops = [...document.querySelectorAll<HTMLElement>("a[href], button, input, textarea, select, summary")].filter((e) => e.getClientRects().length);
      stops[stops.indexOf(field) - 1].focus({ preventScroll: true });
    }, id);
    await settle(page);
    await page.evaluate((id) => {
      const field = document.getElementById(id)!;
      window.scrollTo({ top: scrollY + field.getBoundingClientRect().bottom - innerHeight - 18, behavior: "instant" });
    }, id);
    await settle(page);
    const below = await page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().bottom - innerHeight), id);
    expect(below, id).toBe(18);
    await page.keyboard.press("Tab");
    await expect(page.locator(`#${id}`)).toBeFocused();
    const fit = () =>
      page.evaluate(() => {
        const el = document.activeElement!;
        const cs = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return {
          clearOfHeader: box.top >= parseFloat(cs.scrollMarginTop) - 1,
          clearOfFold: box.bottom <= innerHeight - parseFloat(cs.scrollMarginBottom) + 1,
        };
      });
    await expect.poll(fit, { message: id }).toEqual({ clearOfHeader: true, clearOfFold: true });
  }
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("MO-17: tabbing to the skip link and through the header leaves the page where it is", async ({ page }, info) => {
    // P4-QA (skip link): the skip link and the header are fixed, and sit
    // inside their own scroll margin (the header's height). focus.ts used to
    // "lift" each into its margins, moving the page about 70px up per Tab:
    // a section landed at the top sat 72px down after the first one. A
    // scroll cannot move a fixed box, so nothing is scrolled for one.
    test.skip(info.project.name === "phone", "keyboard focus on PC");
    await open(page, "method");
    expect(Math.abs(await sectionTop(page, "method"))).toBe(0);
    for (let k = 0; k < 4; k++) {
      await page.keyboard.press("Tab");
      await settle(page);
      await page.waitForTimeout(150);
      expect(Math.abs(await sectionTop(page, "method")), `after Tab ${k + 1}`).toBe(0);
    }
    await expect(page.locator(".site-header a").first()).toBeVisible();
  });
});
