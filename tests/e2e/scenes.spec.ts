// E2E-SC: the cinematic scenes (src/motion/scenes). The opening plays once a
// session and never where it should not; the pinned scenes run on a PC and
// stand down where they would not fit; the page keeps the reader's place,
// keyboard focus and links working through every pin; reduced motion and a
// phone get the page as served.
import type { Page } from "@playwright/test";
import { expect, test } from "./helpers/fixtures";
import { go, open, pathOf, sectionTop, settle, type Lang } from "./helpers/page";

const PC = (name: string) => name === "desktop";

/** Scroll to a share (0..1) of a pinned scene's run; settles. */
async function runTo(page: Page, scene: ".reel" | ".strip", share: number) {
  await page.evaluate(
    ([sel, p]) => {
      const spacer = document.querySelector(sel)!.closest(".pin-spacer") as HTMLElement;
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
      const start = spacer.getBoundingClientRect().top + scrollY - nav;
      const run = spacer.offsetHeight - (document.querySelector(sel) as HTMLElement).offsetHeight;
      window.scrollTo({ top: start + run * (p as number), behavior: "instant" });
    },
    [scene, share] as const,
  );
  await settle(page);
  // The scrub eases in behind the scroll.
  await page.waitForTimeout(700);
}

test.describe("SC-01 the opening", () => {
  test.use({ opening: true });

  test("plays once a session, at the top, and is gone in under 2s", async ({ page }) => {
    await page.goto(pathOf("en"));
    expect(await page.evaluate(() => document.documentElement.classList.contains("is-opening"))).toBe(true);
    await expect(page.locator(".opening")).toBeVisible();
    // Decoration: it never takes a click.
    expect(await page.locator(".opening").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
    await page.waitForFunction(() => !document.documentElement.classList.contains("is-opening"), null, { timeout: 2_500 });
    await expect(page.locator(".opening")).toBeHidden();
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.classList.contains("is-opening"))).toBe(false);
  });

  // P4-QA-09: the gesture that hurries the opening does not also move the
  // page under it (Space used to land the reader at y=860, mid pull-back).
  for (const how of ["Space", "wheel"] as const) {
    test(`hurried with ${how}, it ends on the first view`, async ({ page }) => {
      await page.goto(pathOf("en"));
      await page.waitForFunction(() => !!document.documentElement.dataset.motion);
      if (how === "Space") await page.keyboard.press(" ");
      else await page.mouse.wheel(0, 300);
      await page.waitForFunction(() => !document.documentElement.classList.contains("is-opening"), null, { timeout: 2_500 });
      await settle(page);
      expect(await page.evaluate(() => Math.round(scrollY))).toBe(0);
    });
  }

  // P4-QA-06: on a slow link the card is the loading state for at most 1.5s,
  // and it fades out rather than vanishing at a cut.
  test("a module that has not come by 1.5s: the card fades out, and is gone by 2s", async ({ page }) => {
    await page.route(/layout\.astro_astro_type_script[^/]*\.js$/, async (route) => {
      await new Promise((r) => setTimeout(r, 2_500));
      await route.continue();
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __card: [number, number][] };
      w.__card = [];
      const tick = () => {
        const card = document.querySelector(".opening");
        const on = document.documentElement.classList.contains("is-opening");
        w.__card.push([performance.now(), on && card ? Number(getComputedStyle(card).opacity) : -1]);
        if (performance.now() < 3_000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(pathOf("en"), { waitUntil: "commit" });
    await page.waitForTimeout(3_200);
    const samples = await page.evaluate(() => (window as unknown as { __card: [number, number][] }).__card);
    const shown = samples.filter(([, o]) => o >= 0);
    expect(shown.length).toBeGreaterThan(0);
    // Gone by 2s after navigation (it used to hold the page until the
    // module came, 2.6s here, and then vanish).
    expect(Math.max(...shown.map(([t]) => t))).toBeLessThan(2_000);
    // And part way through a fade on the way.
    expect(shown.some(([, o]) => o > 0.05 && o < 0.95)).toBe(true);
  });

  test("a link into a section skips it", async ({ page }) => {
    await page.goto(`${pathOf("en")}#works`);
    expect(await page.evaluate(() => document.documentElement.classList.contains("is-opening"))).toBe(false);
  });

  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("never plays", async ({ page }) => {
      await page.goto(pathOf("en"));
      expect(await page.evaluate(() => document.documentElement.classList.contains("is-opening"))).toBe(false);
      await expect(page.locator(".opening")).toBeHidden();
    });
  });

  test.describe("no script", () => {
    test.use({ javaScriptEnabled: false });
    test("never shows", async ({ page }) => {
      await page.goto(pathOf("en"));
      await expect(page.locator(".opening")).toBeHidden();
    });
  });
});

test("SC-02: the hero frame is a storyboard that draws itself in, and shows no project", async ({ page }) => {
  await open(page);
  expect(await page.locator("#home img").count()).toBe(0);
  const board = page.locator("#home .storyboard");
  await expect(board).toHaveAttribute("aria-hidden", "true");
  await expect(board).toHaveAttribute("data-revealed", "");
  // Drawn: every stroke and label back to the served markup.
  const left = await board.evaluate((svg) => [...svg.querySelectorAll("path, rect, text")].filter((e) => e.getAttribute("style")).length);
  expect(left).toBe(0);
});

test("SC-03: the pull-back holds the first view, and the logo still goes home", async ({ page }, info) => {
  test.skip(!PC(info.project.name), "pinned scenes are PC only");
  await open(page);
  const top = () => page.locator(".hero-inner").evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const before = await top();
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 0.3, behavior: "instant" }));
  await settle(page);
  expect(await top()).toBe(before);
  await page.locator(".site-logo").click();
  await settle(page);
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(0);
});

test.describe("SC-04 the Works reel (PC)", () => {
  test.skip(({ isMobile }) => isMobile, "pinned scenes are PC only");

  test("runs the eight frames, counter, index and progress in step", async ({ page }) => {
    await open(page, "works");
    await expect(page.locator(".reel")).toHaveClass(/is-reel/);
    const counter = page.locator("[data-reel-current]");
    await runTo(page, ".reel", 0);
    await expect(counter).toHaveText("01");
    await runTo(page, ".reel", 1);
    await expect(counter).toHaveText("08");
    // The last frame is the one on screen.
    const last = await page.locator(".featured-item").last().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= -1 && r.right <= innerWidth + 1;
    });
    expect(last).toBe(true);
    // The index takes the reader to a frame.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("[data-reel-to='2']").click();
    await settle(page);
    await page.waitForTimeout(700);
    await expect(counter).toHaveText("03");
  });

  test("keyboard: focus moving into a frame brings that frame on screen", async ({ page }) => {
    await open(page, "works");
    await runTo(page, ".reel", 0);
    // The last frame with a link: well off screen to the right at the start.
    const i = await page.locator(".featured-item").evaluateAll((els) => els.map((e) => !!e.querySelector("a.text-link")).lastIndexOf(true));
    expect(i).toBeGreaterThan(2);
    await page.locator(".featured-item").nth(i).locator("a.text-link").focus();
    await settle(page);
    await page.waitForTimeout(700);
    const frame = await page.locator(".featured-item").nth(i).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), w: innerWidth };
    });
    expect(frame.left).toBeGreaterThanOrEqual(0);
    expect(frame.right).toBeLessThanOrEqual(frame.w);
    await expect(page.locator("[data-reel-current]")).toHaveText(String(i + 1).padStart(2, "0"));
  });

  // P4-QA-04: a frame at rest is centred, the first and the last too, and
  // only its words show: a neighbour's are faded (never cut at the screen's
  // edge), still there for assistive technology and the keyboard.
  test("the current frame is centred and alone in speaking; neighbours show only their screenshot", async ({ page }) => {
    for (const [w, h] of [[1366, 768], [1920, 1000]] as const) {
      await page.goto("about:blank");
      await page.setViewportSize({ width: w, height: h });
      await open(page, "works");
      for (const [share, i] of [[0, 0], [4 / 7, 4], [1, 7]] as const) {
        await runTo(page, ".reel", share);
        const r = await page.evaluate((i) => {
          const vp = document.querySelector(".reel-viewport")!.getBoundingClientRect();
          const frames = [...document.querySelectorAll(".featured-item")];
          const f = frames[i].getBoundingClientRect();
          const textOpacity = frames.map((el) => getComputedStyle(el.querySelector(".featured-text")!).opacity);
          return {
            current: frames.map((el) => el.hasAttribute("data-current")).indexOf(true),
            offCentre: Math.round(Math.abs(f.left - vp.left - (vp.right - f.right))),
            textOpacity,
            hidden: frames.filter((el) => el.closest("[aria-hidden='true']")).length,
          };
        }, i);
        const where = `${w}x${h} frame ${i}`;
        expect(r.current, where).toBe(i);
        // (A pixel or two of rounding, and the scrub's last ease.)
        expect(r.offCentre, where).toBeLessThanOrEqual(4);
        expect(r.textOpacity, where).toEqual(r.textOpacity.map((_, k) => (k === i ? "1" : "0")));
        expect(r.hidden, where).toBe(0);
      }
    }
  });

  // P4-QA-07: on the Japanese page a title is set at the English size; only
  // a title with a long katakana word is sized down to its column (and that
  // word never splits: i18n.spec E2E-33).
  test("ja: titles are the English size, unless a katakana word needs less", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page, "works", "ja");
    await expect(page.locator(".reel")).toHaveClass(/is-reel/);
    const sizes = await page.locator(".featured-title").evaluateAll((els) =>
      els.map((e) => ({ kana: e.hasAttribute("data-kana-run"), px: parseFloat(getComputedStyle(e).fontSize), text: e.textContent })),
    );
    for (const t of sizes.filter((t) => !t.kana)) expect(t.px, t.text ?? "").toBeGreaterThanOrEqual(28);
  });

  for (const lang of ["en", "ja"] as Lang[]) {
    test(`${lang}: at every PC size it either fits every frame or stands down`, async ({ page }) => {
      const out: string[] = [];
      for (const [w, h] of [[1024, 600], [1024, 768], [1280, 720], [1366, 640], [1440, 900], [1920, 1000]] as const) {
        // A fresh load at each size: the same URL again is a same-page jump,
        // which would measure the reel left over from the last size while
        // its resize re-fit (200ms debounce) is still pending.
        await page.goto("about:blank");
        await page.setViewportSize({ width: w, height: h });
        await open(page, "works", lang);
        const r = await page.evaluate(() => {
          const reel = document.querySelector(".reel")!;
          if (!reel.classList.contains("is-reel")) return "served";
          const vp = reel.querySelector(".reel-viewport")!.getBoundingClientRect();
          const over = [...reel.querySelectorAll(".featured-text, .featured-shot")].filter((b) => b.getBoundingClientRect().bottom > vp.bottom + 1);
          return over.length ? `${over.length} boxes past the bottom` : "reel";
        });
        if (r !== "reel" && r !== "served") out.push(`${w}x${h}: ${r}`);
        // A 1440x900 screen always has the reel.
        if (w === 1440 && r !== "reel") out.push(`${w}x${h}: no reel`);
      }
      expect(out).toEqual([]);
    });
  }
});

test.describe("SC-05 Method, comp to code", () => {
  const state = (page: Page) =>
    page.evaluate(() => {
      const sheet = document.querySelector('[data-scene="comp"]')!;
      const o = (sel: string) => Number(getComputedStyle(sheet.querySelector(sel)!).opacity);
      return { picture: o(".comp-sheet-frame picture"), verify: o(".comp-verify") };
    });

  test("where the sheet is sticky, the steps scrub it: blank paper before, the finished sheet after", async ({ page }) => {
    // Sticky beside the steps on PC, over them on a tall phone (phase 5).
    await open(page, "method");
    expect(await page.locator('[data-scene="comp"]').evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    await page.evaluate(() => window.scrollTo({ top: document.getElementById("method")!.getBoundingClientRect().top + scrollY, behavior: "instant" }));
    await settle(page);
    expect((await state(page)).verify).toBe(0);
    await page.evaluate(() => {
      const steps = document.querySelector(".method-steps")!;
      window.scrollTo({ top: steps.getBoundingClientRect().bottom + scrollY - innerHeight * 0.6, behavior: "instant" });
    });
    await settle(page);
    await expect.poll(() => state(page)).toEqual({ picture: 1, verify: 1 });
    await expect(page.locator(".method-step[data-active]")).toHaveCount(1);
  });

  // P5-QA-04: on a narrow screen the sheet sticks over the steps only where a
  // whole step fits between it and the phone's bottom bar; P5-QA-10: and it
  // wastes no paper under its caption.
  for (const lang of ["en", "ja"] as const) {
    test(`on a narrow screen, wherever the sheet is sticky a whole step fits under it (${lang})`, async ({ page }, info) => {
      test.skip(PC(info.project.name), "narrow screens");
      await open(page, "method", lang);
      const bad: string[] = [];
      const sizes: [number, number][] = [];
      // Each band's edges and its threshold heights (global.css).
      for (const w of [320, 340, 360, 375, 390, 414, 430, 450, 479, 480, 540, 600, 673, 720, 767, 768, 834, 899, 900, 1000, 1023])
        for (const h of [640, 667, 700, 740, 750, 780, 844, 896, 920, 932, 1000, 1020, 1080, 1194]) sizes.push([w, h]);
      for (const [w, h] of sizes) {
        await page.setViewportSize({ width: w, height: h });
        const m = await page.evaluate(async () => {
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const sheet = document.querySelector<HTMLElement>(".comp-sheet")!;
          if (getComputedStyle(sheet).position !== "sticky") return null;
          const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
          const bar = document.querySelector<HTMLElement>(".bottom-bar")!.offsetHeight;
          const step = Math.max(...[...document.querySelectorAll<HTMLElement>(".method-step")].map((s) => s.offsetHeight));
          const sb = sheet.getBoundingClientRect();
          const foot = Math.max(...[".comp-sheet-frame", ".comp-sheet-caption"].map((s) => sheet.querySelector(s)!.getBoundingClientRect().bottom));
          return { room: innerHeight - nav - sb.height - bar, step, dead: Math.round(sb.bottom - foot) };
        });
        if (!m) continue;
        if (m.room < m.step) bad.push(`${w}x${h}: ${Math.round(m.room)}px for a ${m.step}px step`);
        if (w < 1024 && m.dead > 14) bad.push(`${w}x${h}: ${m.dead}px of paper under the caption`);
      }
      expect(bad).toEqual([]);
    });
  }

  test("a common phone and a tablet held upright keep the sticky sheet", async ({ page }, info) => {
    test.skip(PC(info.project.name), "narrow screens");
    for (const [w, h] of [[390, 844], [768, 1024]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, "method");
      expect(await page.locator('[data-scene="comp"]').evaluate((el) => getComputedStyle(el).position), `${w}x${h}`).toBe("sticky");
    }
  });

  test("on a short phone it is not sticky, and plays once on arrival", async ({ page }, info) => {
    test.skip(PC(info.project.name), "a phone's height");
    // P5-QA-04: 375x667 left a 328px step 231px under the sticky sheet.
    await page.setViewportSize({ width: 375, height: 667 });
    await open(page, "method");
    expect(await page.locator('[data-scene="comp"]').evaluate((el) => getComputedStyle(el).position)).not.toBe("sticky");
    await page.locator('[data-scene="comp"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-scene="comp"]')).toHaveAttribute("data-revealed", "");
    expect(await state(page)).toEqual({ picture: 1, verify: 1 });
    // P4-QA-08: played through, the sheet is as served but for the faint
    // lines (step 04's resting state).
    const left = await page.locator('[data-scene="comp"]').evaluate((sheet) =>
      [...sheet.querySelectorAll("[style]")]
        .filter((e) => !e.matches(".comp-redlines") && e.getAttribute("style")!.trim())
        .map((e) => `${e.tagName}: ${e.getAttribute("style")}`),
    );
    expect(left).toEqual([]);
  });
});

test.describe("SC-06 Journey, the strip (PC)", () => {
  test.skip(({ isMobile }) => isMobile, "pinned scenes are PC only");

  test("runs the stages across; every dot sits on the rail; the last stage ends in view", async ({ page }) => {
    await open(page, "journey");
    await expect(page.locator(".strip")).toHaveClass(/is-strip/);
    await runTo(page, ".strip", 0);
    const dots = await page.evaluate(() => {
      const list = document.querySelector(".journey-list")!;
      const rail = list.getBoundingClientRect().top + parseFloat(getComputedStyle(list, "::before").top);
      return [...document.querySelectorAll(".journey-body")].map((b) => {
        const s = getComputedStyle(b, "::before");
        return Math.round(b.getBoundingClientRect().top + parseFloat(s.top) + parseFloat(s.height) / 2 - rail);
      });
    });
    for (const d of dots) expect(Math.abs(d)).toBeLessThanOrEqual(1);
    await runTo(page, ".strip", 1);
    const last = await page.locator(".journey-stage").last().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.right <= innerWidth && r.left >= 0;
    });
    expect(last).toBe(true);
    // Every year has rolled into place.
    const years = await page.locator(".journey-year > span").evaluateAll((els) => els.map((e) => getComputedStyle(e).transform));
    for (const t of years) expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(t);
  });
});

test.describe("SC-07 header and chapter rail", () => {
  test("past the first view the pill asks for contact", async ({ page }) => {
    await open(page);
    const pill = page.locator(".site-header-cta");
    if (!(await pill.isVisible())) return; // the phone bar has no pill
    await expect(pill).toHaveAttribute("href", "#works");
    await go(page, "method");
    await expect(pill).toHaveAttribute("href", "#contact");
  });

  test("the rail marks the chapter, hides over the first view, and reads on the dark bands", async ({ page }, info) => {
    test.skip(!PC(info.project.name), "the rail is PC only");
    await open(page);
    const rail = page.locator(".chapter-rail");
    await expect(rail).toHaveAttribute("data-hidden", "true");
    await expect(rail).toHaveAttribute("aria-hidden", "true");
    await go(page, "about");
    await expect(rail).toHaveAttribute("data-hidden", "false");
    await expect(rail.locator("a[data-current]")).toHaveAttribute("href", "#about");
    for (const t of await rail.locator("li").evaluateAll((els) => els.map((e) => e.getAttribute("data-tone")))) expect(t).toBe("light");
    await go(page, "contact");
    for (const t of await rail.locator("li").evaluateAll((els) => els.map((e) => e.getAttribute("data-tone")))) expect(t).toBe("dark");
    // P4-QA-03: with a band's edge across the rail, each item takes the tone
    // of what is behind it (one tone for the whole rail left half of it
    // unreadable).
    for (const edge of ["top", "bottom"] as const) {
      await page.evaluate((edge) => {
        const band = document.querySelector("#works .band-theatre")!.getBoundingClientRect();
        window.scrollTo({ top: scrollY + (edge === "top" ? band.top : band.bottom) - innerHeight / 2, behavior: "instant" });
      }, edge);
      await settle(page);
      const items = await rail.locator("li").evaluateAll((els) =>
        els.map((li) => {
          const r = li.getBoundingClientRect();
          const header = document.querySelector(".site-header")!;
          const under = document.elementsFromPoint(innerWidth - 12, r.top + r.height / 2).find((e) => !header.contains(e));
          return { want: under?.closest(".band-theatre") ? "dark" : "light", got: li.getAttribute("data-tone") };
        }),
      );
      expect(new Set(items.map((i) => i.want)).size, `the ${edge} edge crosses the rail`).toBe(2);
      for (const i of items) expect(i.got).toBe(i.want);
    }
    // Out of the tab order: the nav is the keyboard's way.
    for (const t of await rail.locator("a").evaluateAll((els) => els.map((e) => e.getAttribute("tabindex")))) expect(t).toBe("-1");
  });
});

test.describe("SC-08 landing on a section below the pins", () => {
  for (const id of ["method", "journey", "contact"] as const) {
    test(`/#${id} is at the top once the scenes are built`, async ({ page }) => {
      await open(page, id);
      expect(Math.abs(await sectionTop(page, id))).toBeLessThanOrEqual(1);
    });
  }
});

test.describe("SC-09 reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("no pins, no relaid sections, the comp sheet finished", async ({ page }) => {
    await open(page, "works");
    expect(await page.locator(".pin-spacer").count()).toBe(0);
    await expect(page.locator(".reel")).not.toHaveClass(/is-reel/);
    await expect(page.locator(".strip")).not.toHaveClass(/is-strip/);
    const finished = await page.evaluate(() => {
      const sheet = document.querySelector('[data-scene="comp"]')!;
      return [".comp-redlines", ".comp-sheet-frame picture", ".comp-verify"].map((s) => getComputedStyle(sheet.querySelector(s)!).opacity);
    });
    expect(finished).toEqual(["1", "1", "1"]);
  });
});

// P4-QA-01: every first visit has the consent banner. The pinned reel leaves
// it room, so a frame's link tabbed to lands in full view -- under the
// header, above the banner (SC 2.4.11) -- with its own frame current: the
// reel places the page, and nothing else moves it (the banner's lift used
// to scroll the pin on a frame under the focused link).
test.describe("SC-10 the reel with the consent banner showing (PC)", () => {
  test.skip(({ isMobile }) => isMobile, "pinned scenes are PC only");
  test.use({ seed: { consent: null } });

  for (const [w, h] of [[1440, 900], [1920, 1000]] as const) {
    test(`${w}x${h}: Tab through the frames: each link clear of the header and the banner, its frame current`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, "works");
      const banner = page.locator(".cookie-banner");
      await expect(banner).toBeVisible();
      // The scene re-fits for the banner (scene.ts waits 200ms) and settles.
      await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--banner-h"))).not.toBe("");
      await page.waitForTimeout(400);
      await settle(page);
      await expect(page.locator(".reel")).toHaveClass(/is-reel/);
      const bannerTop = await banner.evaluate((el) => el.getBoundingClientRect().top);
      // Start just before the reel's first frame.
      await page.locator(".reel .works-subhead").evaluate((el) => {
        el.setAttribute("tabindex", "-1");
        (el as HTMLElement).focus();
      });
      const bad: string[] = [];
      let seen = 0;
      for (let k = 0; k < 12; k++) {
        await page.keyboard.press("Tab");
        await settle(page);
        await page.waitForTimeout(600);
        const r = await page.evaluate(() => {
          const a = document.activeElement!;
          const item = a.closest(".featured-item");
          if (!item) return null;
          const i = [...document.querySelectorAll(".featured-item")].indexOf(item);
          const b = a.getBoundingClientRect();
          const text = item.querySelector(".featured-text")!.getBoundingClientRect();
          const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"));
          return {
            i,
            top: b.top,
            bottom: b.bottom,
            nav,
            current: document.querySelector("[data-reel-current]")!.textContent,
            textIn: text.left >= -1 && text.right <= innerWidth + 1,
          };
        });
        if (!r) break;
        seen++;
        const where = `frame ${r.i}`;
        if (r.top < r.nav) bad.push(`${where}: link under the header (${r.top} < ${r.nav})`);
        if (r.bottom > bannerTop) bad.push(`${where}: link under the banner (${r.bottom} > ${bannerTop})`);
        if (r.current !== String(r.i + 1).padStart(2, "0")) bad.push(`${where}: counter reads ${r.current}`);
        if (!r.textIn) bad.push(`${where}: its words are off screen`);
      }
      expect(seen).toBeGreaterThan(3);
      expect(bad).toEqual([]);
    });
  }

  test("answering the banner gives the reel the whole screen back, and keeps the reader in Works", async ({ page }) => {
    await open(page, "works");
    await expect(page.locator(".cookie-banner")).toBeVisible();
    await page.waitForTimeout(400);
    await settle(page);
    const height = () => page.locator(".reel").evaluate((el) => Math.round(el.getBoundingClientRect().height));
    const short = await height();
    await page.locator(".cookie-banner .cookie-btn").first().click();
    await expect(page.locator(".cookie-banner")).toHaveCount(0);
    await page.waitForTimeout(400);
    await settle(page);
    expect(await height()).toBeGreaterThan(short);
    expect(Math.abs(await sectionTop(page, "works"))).toBeLessThanOrEqual(1);
  });
});

// P4-QA-02, -05, -08: tearing the scenes down mid-way (reduced motion
// switched on, a breakpoint crossed) keeps the reader in the section they
// were reading, and leaves the page as served: no year still rolled down,
// no zero transform or opacity left inline.
test.describe("SC-11 a scene torn down mid-way (PC)", () => {
  test.skip(({ isMobile }) => isMobile, "pinned scenes are PC only");

  const atTop = (page: Page) =>
    page.evaluate(() => [...document.querySelectorAll("main > section")].find((s) => s.getBoundingClientRect().bottom > 1)?.id);
  const leftovers = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll(".hero-frame, .hero-copy, .kpi-strip, .hero-vertical, .featured-list, .featured-item, .journey-list, .journey-year > span")]
        .filter((e) => /transform|opacity/.test(e.getAttribute("style") ?? ""))
        .map((e) => `${e.className}: ${e.getAttribute("style")}`),
    );

  for (const how of ["reduced motion", "a narrower window", "a tablet turned upright"] as const) {
    test(`in the strip, then ${how}: still in Journey, as served`, async ({ page }) => {
      if (how === "a tablet turned upright") await page.setViewportSize({ width: 1024, height: 768 });
      await open(page, "journey");
      await expect(page.locator(".strip")).toHaveClass(/is-strip/);
      await runTo(page, ".strip", how === "a tablet turned upright" ? 0.8 : 0.3);
      expect(await atTop(page)).toBe("journey");
      if (how === "reduced motion") await page.emulateMedia({ reducedMotion: "reduce" });
      else if (how === "a narrower window") await page.setViewportSize({ width: 900, height: 900 });
      else await page.setViewportSize({ width: 768, height: 1024 });
      await expect(page.locator(".strip")).not.toHaveClass(/is-strip/);
      await settle(page);
      expect(await atTop(page)).toBe("journey");
      const years = await page.locator(".journey-year > span").evaluateAll((els) => els.map((e) => getComputedStyle(e).transform));
      for (const t of years) expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(t);
      expect(await leftovers(page)).toEqual([]);
    });
  }

  test("in the reel, then reduced motion: still in Works, as served", async ({ page }) => {
    await open(page, "works");
    await runTo(page, ".reel", 0.6);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".reel")).not.toHaveClass(/is-reel/);
    await settle(page);
    expect(await atTop(page)).toBe("works");
    expect(await leftovers(page)).toEqual([]);
  });
});
