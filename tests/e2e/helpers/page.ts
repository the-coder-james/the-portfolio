// Navigation and settling. No fixed sleeps in specs: settle() waits for
// hydration, fonts, finite animations and a still scroll.
import type { Page } from "@playwright/test";

export type Lang = "en" | "ja";
export type Section = "home" | "message" | "works" | "method" | "about" | "journey" | "contact";

/** Every section of the page, in reading order. */
export const SECTIONS: Section[] = ["home", "message", "works", "method", "about", "journey", "contact"];

/** The page path of a language, relative to the base URL. */
export const pathOf = (lang: Lang) => (lang === "en" ? "" : "ja/");

const readiness = (page: Page) =>
  page.evaluate(() => ({
    // client:idle islands wait for requestIdleCallback, which a loaded
    // machine can starve for several seconds.
    readyState: document.readyState,
    unhydrated: [...document.querySelectorAll("astro-island[ssr]")].map((i) => (i.getAttribute("component-url") ?? "").split("/").pop()),
  }));

/** Wait until the page is quiet: hydrated, fonts in, motion done, scroll still. */
export async function settle(page: Page, { timeout = 30_000 } = {}) {
  try {
    // readyState first: straight after a navigation commits, the new document
    // is still empty, so "no unhydrated island" would hold vacuously.
    await page.waitForFunction(
      () => document.readyState === "complete" && !!document.querySelector("astro-island") && !document.querySelector("astro-island[ssr]"),
      null,
      { timeout },
    );
  } catch (e) {
    throw new Error(`page never became ready: ${JSON.stringify(await readiness(page))}`, { cause: e });
  }
  // Once more if it fails: straight after a navigation commits, Playwright
  // can lose the promise with the old document ("Resulting promise was
  // garbage collected").
  const fonts = () => page.evaluate(() => document.fonts.ready.then(() => undefined));
  await fonts().catch(fonts);
  // A still scroll means two polls in a row at the same position. Forget the
  // previous call's last position first: straight after goBack() the first
  // poll would otherwise match where the last settle() left off.
  await page.evaluate(() => {
    delete (window as unknown as { __qaLastY?: number }).__qaLastY;
  });
  await page.waitForFunction(
    () => {
      // Finite, time-based animations only: infinite decorative loops never
      // end, and scroll-driven ones run for as long as the page exists.
      const running = document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === "running" &&
            a.timeline === document.timeline &&
            a.effect &&
            a.effect.getComputedTiming().endTime !== Infinity,
        ).length;
      // The motion layer (src/motion) animates with GSAP, which the Web
      // Animations API cannot see: wait for it to start (html[data-motion],
      // when script runs) and for every reveal playing to finish.
      const html = document.documentElement;
      // With motion on, the scenes must be built too: their pins move
      // everything below them (html[data-motion-ready]).
      const state = html.dataset.motion;
      const motion =
        !html.classList.contains("js") ||
        (!!state && !html.classList.contains("is-opening") && (state !== "on" || html.hasAttribute("data-motion-ready")));
      const revealing = document.querySelectorAll("[data-revealing]").length;
      const w = window as unknown as { __qaLastY?: number };
      const y = Math.round(window.scrollY);
      const still = w.__qaLastY === y;
      w.__qaLastY = y;
      return running === 0 && motion && revealing === 0 && still;
    },
    null,
    { timeout, polling: 120 },
  );
}

/** Bring a section to the top of the screen on an already-loaded page. */
export async function go(page: Page, section: Section) {
  await page.evaluate((id) => {
    const el = document.getElementById(id)!;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: "instant" });
  }, section);
  await settle(page);
}

/** Load a language's page on a section. */
export async function open(page: Page, section: Section = "home", lang: Lang = "en") {
  await page.goto(`${pathOf(lang)}#${section}`);
  await settle(page);
}

/**
 * Scroll a section's whole height through the screen, the way a reader would,
 * so anything that plays on arrival has played, then rest at its top.
 */
export async function revealAll(page: Page, section: Section) {
  await page.evaluate(async (id) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));
    const el = document.getElementById(id)!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const bottom = top + el.offsetHeight;
    for (let y = top; y < bottom; y += window.innerHeight / 2) {
      window.scrollTo({ top: y, behavior: "instant" });
      await frame();
      await frame();
    }
  }, section);
  await go(page, section);
}

/** Top of a section relative to the viewport, rounded. */
export const sectionTop = (page: Page, id: string) =>
  page.evaluate((i) => Math.round(document.getElementById(i)!.getBoundingClientRect().top), id);

/** The section the header marks as current (the logo stands for Home). */
export const currentSection = (page: Page) =>
  page.evaluate(() => {
    const cur = document.querySelector(".site-header [aria-current='true']");
    return cur?.getAttribute("href")?.replace(/^#/, "") ?? null;
  });

/** On a phone the nav is behind the menu button: open it if it is closed. */
export async function openMenuIfNeeded(page: Page) {
  const toggle = page.locator(".menu-toggle");
  if ((await toggle.isVisible()) && (await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
}
