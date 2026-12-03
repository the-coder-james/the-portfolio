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
 * `html[data-motion]` says which applies: "on", "reduced" or "late".
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { bindScrubs, startTimecode } from "@/motion/ambient";
import { keepFocusInView } from "@/motion/focus";
import { bindReveals, countTexts, unbindReveals } from "@/motion/reveals";
import { startSmoothScroll } from "@/motion/smooth";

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

export function startMotion() {
  const root = document.documentElement;
  const late = root.classList.contains("motion-off");
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  startTimecode();
  refreshOnResize();
  // Not motion, and so not gated by it: a focused control's landing, with
  // or without smooth scrolling (focus.ts).
  keepFocusInView();

  const mm = gsap.matchMedia();
  mm.add({ motion: MOTION_QUERY, reduce: `not all and ${MOTION_QUERY}` }, (ctx) => {
    const motion = !!ctx.conditions?.motion;
    root.dataset.motion = !motion ? "reduced" : late ? "late" : "on";
    if (!motion || late) return;

    const texts = countTexts();
    let alive = true;
    fontsSettled().then(() => {
      if (!alive) return;
      ctx.add(() => {
        bindReveals();
        bindScrubs();
      });
    });
    return () => {
      alive = false;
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
