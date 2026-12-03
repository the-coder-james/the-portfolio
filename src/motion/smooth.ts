/**
 * Lenis: inertial wheel scrolling on PC, driven by GSAP's ticker so
 * ScrollTrigger reads the same position Lenis paints.
 *
 * Only for a fine pointer at PC width without reduced motion (index.ts holds
 * the query). Touch keeps the platform's own scrolling, and a phone never
 * downloads Lenis: it is imported here, on demand.
 *
 * Lenis writes the position with behavior "instant" and follows any native
 * scroll it did not make, so the page's plain anchor links (the header, the
 * skip link), CSS smooth scrolling and the header's hash handling all work as
 * before: Lenis's own `anchors` option is off on purpose, because it would
 * take the jump from the browser and lose the history entry and the focus
 * start point that come with it.
 *
 * Lenis ignores native scrolling while its own glide runs, and the glide
 * would then drag the page back to where the wheel was heading. So anything
 * that moves the page itself -- a key (arrows, Space, Tab), focus moving (the
 * browser scrolls the focused control into view), an in-page link, a hash
 * change -- ends the glide first, and the browser's scroll stands. (Where a
 * focused text field lands is focus.ts's business: Chrome cuts that scroll
 * short with or without Lenis.)
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Starts Lenis; resolves to the function that stops it. */
export async function startSmoothScroll(): Promise<() => void> {
  const { default: Lenis } = await import("lenis");
  const lenis = new Lenis({
    lerp: 0.1,
    autoRaf: false,
    // A box that scrolls on its own (the filter listbox, a long textarea)
    // keeps the wheel while it can still scroll.
    allowNestedScroll: true,
  });
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const yield_ = () => {
    if (lenis.isScrolling === "smooth") lenis.reset();
  };
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.('a[href^="#"]')) yield_();
  };
  const opts = { capture: true, passive: true } as const;
  addEventListener("keydown", yield_, opts);
  addEventListener("focusin", yield_, opts);
  addEventListener("click", onClick, opts);
  addEventListener("hashchange", yield_, opts);

  return () => {
    removeEventListener("keydown", yield_, opts);
    removeEventListener("focusin", yield_, opts);
    removeEventListener("click", onClick, opts);
    removeEventListener("hashchange", yield_, opts);
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(500, 33);
    lenis.destroy();
  };
}
