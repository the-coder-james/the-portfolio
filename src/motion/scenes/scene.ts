/**
 * What the pinned scenes share.
 *
 * A pinned scene re-lays its section out (`.is-reel`, `.is-strip`) and holds
 * it for a stretch of scroll. It may only do that where the new layout fits
 * the screen: nothing in a section is ever clipped or scrolled inside a box of
 * its own (CLAUDE.md), and a frame whose text ran past the bottom of a pinned
 * screen would be exactly that. So a scene measures itself once laid out and
 * stands down -- the section stays as served -- when it does not fit, and
 * checks again as the window changes size.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Pinned scenes: a PC screen of some height, with motion welcome. */
export const SCENE_QUERY = "(min-width: 1024px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)";

/** The fixed header's height: pinned scenes sit just under it. */
export const navH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;

/**
 * Where a pinned scene holds focus placement itself (reel.ts): a pinned box
 * does not move when the page scrolls -- the scene behind it does -- so
 * focus.ts and the consent banner's lift leave a control inside it alone.
 * CookieBanner.tsx spells the same selector (an island imports nothing of
 * the motion layer).
 */
export const PLACES_FOCUS = "[data-places-focus]";

/** Does every box in `boxes` end inside `frame` (1px of rounding allowed)? */
export function fitsIn(frame: Element, boxes: Iterable<Element>) {
  const bottom = frame.getBoundingClientRect().bottom + 1;
  for (const b of boxes) if (b.getBoundingClientRect().bottom > bottom) return false;
  return true;
}

/**
 * The screen a pinned scene has: what the header and the consent banner
 * leave (global.css sizes .is-reel and .is-strip by --nav-h and --banner-h).
 * Each is set on <html> as it is measured, so a change to either -- the
 * banner shown on a first visit, then answered -- calls `onChange`.
 */
function watchRoom(onChange: () => void): () => void {
  const root = document.documentElement;
  const read = () => ["--nav-h", "--banner-h"].map((p) => root.style.getPropertyValue(p)).join();
  let last = read();
  const mo = new MutationObserver(() => {
    const now = read();
    if (now === last) return;
    last = now;
    onChange();
  });
  mo.observe(root, { attributes: true, attributeFilter: ["style"] });
  return () => mo.disconnect();
}

/**
 * Run a scene on `root` while its layout fits: `layout` is the class that
 * lays the section out for the scene, `fits` measures that layout, `setup`
 * builds the scene. `otherwise` (optional) is what runs when it does not fit.
 * Each runs in its own gsap.context, so tearing it down reverts every tween,
 * pin and style it made; either may return extra cleanup, which runs after
 * that revert (so it has the last word on any inline style left behind).
 *
 * It checks again as the window changes size, and as the header or the
 * consent banner change the room the scene has; and when a font finishes
 * loading, it measures the layout it is running (`holds`, by default `fits`)
 * and rebuilds only if that no longer fits -- the Japanese faces arrive after
 * the first paint (layout.astro), and a description with a few Japanese
 * words re-wrapped under the reel's fit (phase 6). Font slices keep arriving
 * as the reader scrolls, so it never rebuilds a layout that still fits.
 *
 * Returns the function that stops the scene for good.
 */
export function fittedScene(
  root: HTMLElement,
  layout: string,
  fits: () => boolean,
  setup: () => void | (() => void),
  otherwise?: () => void | (() => void),
  holds: () => boolean = fits,
): () => void {
  let ctx: gsap.Context | null = null;
  let extra: void | (() => void);

  const run = (fn: () => void | (() => void)) => {
    ctx = gsap.context(() => {
      extra = fn();
    });
  };
  const down = () => {
    ctx?.revert();
    ctx = null;
    extra?.();
    extra = undefined;
    root.classList.remove(layout);
  };
  const up = () => {
    root.classList.add(layout);
    if (fits()) return run(setup);
    root.classList.remove(layout);
    if (otherwise) run(otherwise);
  };
  // Measure as served, then as the scene: the answer must not depend on
  // the pin it would itself remove. The reader keeps their place.
  const check = () =>
    keepPlace(() => {
      down();
      up();
    });

  up();
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(check, 200);
  };
  addEventListener("resize", later);
  const unwatch = watchRoom(later);
  const onFonts = () => {
    if (root.classList.contains(layout) && !holds()) later();
  };
  document.fonts?.addEventListener("loadingdone", onFonts);
  return () => {
    clearTimeout(timer);
    removeEventListener("resize", later);
    document.fonts?.removeEventListener("loadingdone", onFonts);
    unwatch();
    down();
  };
}

/**
 * Where the reader is: the section at the top of the screen, and how far
 * through it they are. Returns the function that puts them back there after
 * the page's layout has changed (a scene built or torn down adds or removes
 * a pin's worth of scroll), re-measuring the triggers first.
 *
 * A section whose own height did not change comes back to the pixel. One
 * that did (it holds the scene that came or went) comes back to the same
 * share of its height: part way through the reel is part way through the
 * featured rows as served, and the reverse -- not a fixed distance that
 * could now run past the section's end, into the next chapter.
 */
export function holdPlace(): () => void {
  const anchor = [...document.querySelectorAll<HTMLElement>("main > section")].find((s) => s.getBoundingClientRect().bottom > 1);
  const box = anchor?.getBoundingClientRect();
  const atTop = window.scrollY < 1;
  return () => {
    // Triggers are measured in order, each with the pins before it in
    // place: a scene rebuilt (a resize, the banner) is newer than the
    // triggers below it, and measured first it would leave them a pin short.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    if (!anchor || !box || atTop) return;
    const into = Math.max(0, -box.top);
    const h = anchor.getBoundingClientRect().height;
    const want = Math.abs(h - box.height) < 1 ? box.top : -into * (h / Math.max(1, box.height));
    const after = anchor.getBoundingClientRect().top;
    if (Math.abs(after - want) > 0.5) window.scrollTo({ top: window.scrollY + after - want, behavior: "instant" });
  };
}

/**
 * Change the page's layout without moving what the reader sees (holdPlace).
 * This is also what keeps a landing on /#works at the top of Works when the
 * scenes above it are built after the browser has placed it.
 */
export function keepPlace(change: () => void) {
  const restore = holdPlace();
  change();
  restore();
}
