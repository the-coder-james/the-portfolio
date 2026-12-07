/**
 * The motion layer: GSAP + ScrollTrigger for reveals and scroll-linked
 * motion, Lenis for smooth wheel scrolling on PC. Started once per page from
 * layout.astro; everything it animates is server-rendered and readable
 * without it.
 *
 * Fallbacks, in the order they can happen:
 * - No script: html never gets `.js`, and every CSS start state is scoped to
 *   `html.js`, so nothing is hidden (the <noscript> style pins [data-reveal]
 *   visible as well).
 * - Script, but this module never arrives: the inline script in layout.astro
 *   adds `.motion-off` as soon as the chunk fails to load (blocked, offline),
 *   or when html still has no `data-motion` after 3s (a chunk that is only
 *   slow), and every start state is scoped to `:not(.motion-off)`. Arriving
 *   after that, the module leaves the page as it is ("late").
 * - Reduced motion: the CSS start states sit in a no-preference media query,
 *   nothing is bound, Lenis stays off. Switching it on mid-visit reverts
 *   every reveal, scrub and trigger (gsap.matchMedia).
 *
 * `html[data-motion]` says which applies: "on", "reduced" or "late";
 * `html[data-motion-ready]` that the scenes, reveals and scrubs are built
 * (the e2e helpers' settle() waits for it: the pins move what is below them).
 *
 * The scenes (src/motion/scenes) are built first, in page order, then the
 * reveals and scrubs, so every trigger is measured with the pins above it in
 * place; the reader's place is kept across all of it (keepPlace). One context
 * holds everything: crossing a breakpoint the scenes depend on, or switching
 * reduced motion on, rebuilds or reverts the lot (reveals already played stay
 * played), and the reader's place is kept across that too (holdPlace).
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { bindScrubs, startTimecode } from "@/motion/ambient";
import { keepFocusInView } from "@/motion/focus";
import { bindReveals, countTexts, unbindReveals } from "@/motion/reveals";
import { startSmoothScroll } from "@/motion/smooth";
import { playComp, scrubComp } from "@/motion/scenes/comp";
import { pullBack } from "@/motion/scenes/hero";
import { playOpening } from "@/motion/scenes/opening";
import { reel } from "@/motion/scenes/reel";
import { SCENE_QUERY, holdPlace, keepPlace } from "@/motion/scenes/scene";
import { rail, strip } from "@/motion/scenes/strip";

export const MOTION_QUERY = "(prefers-reduced-motion: no-preference)";
/** Smooth scrolling: PC width, a mouse or trackpad, and motion welcome. */
export const SMOOTH_QUERY = `(min-width: 768px) and (pointer: fine) and ${MOTION_QUERY}`;

/** Fonts change line lengths and heights; wait for them, but not for long. */
const fontsSettled = () => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);

/**
 * Re-measure every trigger when the page's height changes: a row opened, an
 * island hydrated, a font slice arriving as its first character scrolls in.
 *
 * The "safe" refresh, never a plain one: a refresh scrolls to the top to
 * measure and back, which cancels a smooth scroll in progress -- a nav link
 * followed on a phone stopped thousands of pixels short when a Japanese ghost
 * word's slice landed mid-way. refresh(true) debounces, and waits for the
 * scroll to end.
 */
function refreshOnResize() {
  let last = document.body.offsetHeight;
  new ResizeObserver(() => {
    const h = document.body.offsetHeight;
    if (h === last) return;
    last = h;
    ScrollTrigger.refresh(true);
  }).observe(document.body);
}

/**
 * Where the comp sheet is sticky, so the steps scrub it: beside them on PC;
 * over them, under the header, on a narrower screen tall enough that a whole
 * step fits between the sheet and the phone's bottom bar (P5-QA-04). The
 * sheet grows with the width, so each band of widths has its own height
 * (global.css, "Method on a narrow screen", repeats these; keep the two in
 * step). Motion is checked on its own (MOTION_QUERY).
 */
const STICKY_QUERY = [
  "(min-width: 1024px)",
  "(max-width: 479px) and (min-height: 750px)",
  "(min-width: 480px) and (max-width: 899px) and (min-height: 920px)",
  "(min-width: 900px) and (max-width: 1023px) and (min-height: 1020px)",
].join(", ");

const one = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

/** Build every scene for the conditions that hold; returns their cleanups. */
function bindScenes(scene: boolean, sticky: boolean): (() => void)[] {
  const out: (() => void)[] = [];
  const hero = one("#home");
  if (hero && scene) out.push(pullBack(hero));
  const reelEl = one('[data-scene="reel"]');
  if (reelEl && scene) out.push(reel(reelEl));
  const sheet = one('[data-scene="comp"]');
  const steps = one(".method-steps");
  if (sheet && steps) {
    if (sticky) out.push(scrubComp(sheet, steps));
    else playComp(sheet);
  }
  const stripEl = one('[data-scene="strip"]');
  const list = stripEl?.querySelector<HTMLElement>(".journey-list");
  if (stripEl && scene) out.push(strip(stripEl));
  else if (list) rail(list);
  return out;
}

export function startMotion() {
  const root = document.documentElement;
  const late = root.classList.contains("motion-off");
  // The reader keeps their place when a media change tears the scenes down
  // or builds them (a breakpoint crossed, reduced motion switched on), as
  // keepPlace() keeps it for every other change of layout. Measured at
  // gsap's matchMediaInit, which must be heard before ScrollTrigger's own
  // (it reverts every pin at once): so this listener is added before the
  // plugin is registered. Put back once the triggers are re-measured
  // ("matchMedia", after ScrollTrigger's refresh).
  // (gsap core's media events: public on the object, as ScrollTrigger uses
  // them, but not in its types.)
  const media = gsap as unknown as { addEventListener(type: string, fn: () => void): void };
  let held: (() => void) | null = null;
  media.addEventListener("matchMediaInit", () => (held ??= holdPlace()));
  // ScrollTrigger reads the page's scroll-behavior once, the first time it
  // asks for the window's scroll position, and only if it saw "smooth" then
  // does it turn smooth scrolling off while a refresh() scrolls to the top
  // and back to measure. A landing on a hash holds it at auto for a moment
  // -- html.is-landing (layout.astro), and the header's own placing, inline,
  // for a frame (Header.tsx) -- so read it without either: read as auto,
  // every later refresh measured mid-glide and put the reader back a pin's
  // length short, 2,000px (P6-QA-07). Both come straight back, before any
  // frame.
  const landing = root.classList.contains("is-landing");
  const inline = root.style.scrollBehavior;
  root.classList.remove("is-landing");
  root.style.scrollBehavior = "";
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.getScrollFunc(window);
  ScrollTrigger.getScrollFunc(window, true);
  root.style.scrollBehavior = inline;
  if (landing) root.classList.add("is-landing");
  media.addEventListener("matchMedia", () => {
    const restore = held;
    held = null;
    restore?.();
  });
  ScrollTrigger.config({ ignoreMobileResize: true });

  startTimecode();
  refreshOnResize();
  // Not motion, and so not gated by it: a focused control's landing, with
  // or without smooth scrolling (focus.ts).
  keepFocusInView();

  const mm = gsap.matchMedia();
  const conditions = {
    motion: MOTION_QUERY,
    reduce: `not all and ${MOTION_QUERY}`,
    scene: SCENE_QUERY,
    sticky: STICKY_QUERY,
  };
  mm.add(conditions, (ctx) => {
    const { motion, scene, sticky } = (ctx.conditions ?? {}) as Record<keyof typeof conditions, boolean>;
    root.dataset.motion = !motion ? "reduced" : late ? "late" : "on";
    if (!motion || late) {
      // The opening never outlives the motion that plays it.
      root.classList.remove("is-opening");
      return;
    }

    const texts = countTexts();
    let alive = true;
    let cleanups: (() => void)[] = [];
    playOpening()
      .then(fontsSettled)
      .then(() => {
        if (!alive) return;
        ctx.add(() =>
          keepPlace(() => {
            cleanups = bindScenes(scene, sticky);
            bindReveals();
            bindScrubs();
            ScrollTrigger.sort();
          }),
        );
        root.dataset.motionReady = "";
      });
    return () => {
      alive = false;
      delete root.dataset.motionReady;
      cleanups.forEach((c) => c());
      unbindReveals(texts);
    };
  });

  mm.add(SMOOTH_QUERY, () => {
    let stop: (() => void) | undefined;
    let gone = false;
    startSmoothScroll().then((s) => (gone ? s() : (stop = s)));
    return () => {
      gone = true;
      stop?.();
    };
  });
}
