/**
 * The opening (scene 0): two ink bars hold a 2.39:1 slit, the signature (the
 * site's mark, as in the header) signs itself with "since 2015" under it, and
 * the bars open onto the first view. Under 1.6s, once a session.
 *
 * Whether it plays is decided before the first paint (the inline script in
 * layout.astro sets html.is-opening), so the hero is never seen and then
 * covered. It is decoration: aria-hidden, never takes a click.
 *
 * - Hurried: any key, wheel or touch plays the rest at four times the pace,
 *   and the gesture that hurries it does not also move the page. The reader
 *   asked for the first view, so that is where they arrive: a Space or a
 *   wheel notch used to land them part way through the hero's pull-back,
 *   under a card they had not yet seen go. Their next gesture scrolls.
 * - Late: until this module arrives the card is the page's loading state,
 *   blank paper between the bars. The head script ends a card the module has
 *   not taken by 1.5s, fading it out (html.opening-out); one that arrives
 *   after a second, with the reader already waiting, skips the signature and
 *   just opens the bars. Neither ever vanishes at a cut.
 *
 * Resolves as the bars begin to open, so the first view's reveals play into
 * the opening rather than under the card.
 */
import { gsap } from "gsap";
import { draw } from "@/motion/primitives";

/** Later than this after navigation, the signature would only hold the reader up. */
const SIGN_BY_MS = 1000;
const KEY = "opening-seen";
/** Keys that scroll the page (a focused field keeps its own). */
const SCROLL_KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"]);

function done(root: HTMLElement) {
  root.classList.remove("is-opening");
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // No storage: the head script never starts an opening without it.
  }
}

export function playOpening(): Promise<void> {
  const root = document.documentElement;
  const card = document.querySelector<HTMLElement>(".opening");
  // Not on, or already fading out under the head script's give-up.
  if (!root.classList.contains("is-opening") || root.classList.contains("opening-out") || !card) return Promise.resolve();
  const sign = performance.now() <= SIGN_BY_MS;

  const mark = card.querySelector(".opening-mark");
  const since = card.querySelector(".opening-since");
  const slit = card.querySelector(".opening-slit");
  const [top, bottom] = card.querySelectorAll(".opening-bar");

  return new Promise((opened) => {
    const tl = gsap.timeline({
      onComplete: () => {
        done(root);
        gsap.set([card, ...card.querySelectorAll("*")], { clearProps: "all" });
        cleanup();
      },
    });
    if (sign) {
      // Signed at three times a pen's pace: under a second for the three strokes.
      if (mark) tl.add(draw(mark, { speed: 3 }), 0.05);
      if (since) tl.fromTo(since, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }, 0.45);
    }
    const open = sign ? Math.max(0.9, tl.duration() + 0.05) : 0;
    tl.call(() => opened(), [], open);
    if (slit) tl.to(slit, { opacity: 0, duration: 0.4, ease: "power1.out" }, open);
    if (top) tl.to(top, { yPercent: -100, duration: 0.6, ease: "power3.inOut" }, open);
    if (bottom) tl.to(bottom, { yPercent: 100, duration: 0.6, ease: "power3.inOut" }, open);

    const hurry = () => tl.timeScale(4);
    // The page stays put: a wheel or a drag is not passed on (Lenis, too,
    // listens on the window, after this capture), a scrolling key does
    // nothing but hurry.
    const still = (e: Event) => {
      hurry();
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
    };
    const onKey = (e: KeyboardEvent) => {
      hurry();
      const field = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]");
      if (SCROLL_KEYS.has(e.key) && !field) e.preventDefault();
    };
    const opts = { capture: true, passive: false } as const;
    const listeners: [string, EventListener][] = [
      ["wheel", still],
      ["touchmove", still],
      ["keydown", onKey as EventListener],
      ["pointerdown", hurry],
      ["touchstart", hurry],
    ];
    listeners.forEach(([e, f]) => addEventListener(e, f, opts));
    const cleanup = () => listeners.forEach(([e, f]) => removeEventListener(e, f, opts));
  });
}
