/**
 * The first view as a shot (PC): scrolling off it, the first view is held for
 * a little over half a screen while the storyboard frame draws back from the
 * reader and the copy around it recedes, then the page moves on. (The frame
 * draws itself in with the first view's reveals: Hero.astro.)
 */
import { gsap } from "gsap";

/**
 * The pinned pull-back. Call inside a context that reverts it (index.ts).
 *
 * The section's content is pinned, never the section: a pinned element is
 * position: fixed, and a link to #home (the logo) could not scroll to it.
 *
 * Returns its cleanup, run after the context's revert: a reverted tween
 * leaves its zero values inline (translate(0, 0), opacity 1), and a
 * transform makes a stacking context the served page does not have.
 */
export function pullBack(hero: HTMLElement): () => void {
  const inner = hero.querySelector<HTMLElement>(".hero-inner");
  if (!inner) return () => {};
  const frame = hero.querySelector(".hero-frame");
  const around = hero.querySelectorAll(".hero-copy, .kpi-strip, .hero-vertical, .hero-catch-vertical");
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    // pinSpacing spelled out: ScrollTrigger turns it off for a pin whose
    // parent is a flex box (.hero is), and the next chapter then slid over
    // the held first view.
    scrollTrigger: { trigger: hero, start: "top top", end: "+=60%", pin: inner, pinSpacing: true, scrub: 0.6 },
  });
  if (frame) tl.to(frame, { scale: 0.86, yPercent: -4, transformOrigin: "50% 40%" }, 0);
  if (around.length) tl.to(around, { opacity: 0.2, y: -28 }, 0);
  return () => gsap.set([frame, ...around].filter(Boolean), { clearProps: "transform,transformOrigin,opacity" });
}
