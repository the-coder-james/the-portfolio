/**
 * Motion tied to the scroll position rather than played once: it runs with the
 * scroll, and backwards when the reader scrolls back, like a film.
 *
 * - `[data-scrub="drift"]`: the Message rows slide, alternate rows in
 *   opposite directions (`--drift` adds to each row's resting offset).
 * - `[data-scrub="rail"]`: the Journey rail draws down the stages as they are
 *   read (`--rail-draw` scales the list's ::before).
 *
 * The timecode is not motion: it is a readout of the scroll position, kept
 * with or without reduced motion.
 */
import { gsap } from "gsap";
import { timecode } from "@/motion/format";

/** How far each Message row drifts either side of its resting offset. */
const DRIFT = 6;

export function bindScrubs(root: ParentNode = document) {
  for (const rows of root.querySelectorAll<HTMLElement>('[data-scrub="drift"]')) {
    const section = rows.closest("section") ?? rows;
    [...rows.children].forEach((row, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      gsap.fromTo(
        row,
        { "--drift": `${-DRIFT * dir}%` },
        { "--drift": `${DRIFT * dir}%`, ease: "none", scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: 0.8 } },
      );
    });
  }
  for (const list of root.querySelectorAll<HTMLElement>('[data-scrub="rail"]')) {
    gsap.fromTo(
      list,
      { "--rail-draw": 0 },
      { "--rail-draw": 1, ease: "none", scrollTrigger: { trigger: list, start: "top 75%", end: "clamp(bottom 75%)", scrub: 0.6 } },
    );
  }
}

/** Keep the timecode's value in step with the scroll, once per frame at most. */
export function startTimecode() {
  const value = document.querySelector<HTMLElement>("[data-timecode]");
  if (!value) return;
  let queued = false;
  const update = () => {
    queued = false;
    value.textContent = timecode(window.scrollY, window.innerHeight);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue, { passive: true });
  update();
}
