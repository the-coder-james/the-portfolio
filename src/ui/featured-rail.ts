/**
 * The featured works on a phone: a rail the reader swipes, frame by frame
 * (CSS scroll-snap, global.css "Works on a phone"). This keeps the counter
 * ("02 / 08") and the dots in step with the frame in view, and brings a frame
 * the keyboard enters whole into view.
 *
 * Phone only: on a PC the same counter belongs to the reel
 * (src/motion/scenes/reel.ts), so this lets go of it above the phone width.
 * Without script the rail still swipes; the counter and dots are hidden.
 */
const SP_QUERY = "(max-width: 767px)";

export function featuredRail() {
  const list = document.querySelector<HTMLElement>(".reel .featured-list");
  const counter = document.querySelector<HTMLElement>("[data-reel-current]");
  const dots = [...document.querySelectorAll<HTMLElement>(".rail-dots > li")];
  if (!list) return;
  const frames = [...list.querySelectorAll<HTMLElement>(":scope > .featured-item")];
  const mq = matchMedia(SP_QUERY);
  let io: IntersectionObserver | null = null;
  let raf = 0;

  const show = (i: number) => {
    if (counter) counter.textContent = String(i + 1).padStart(2, "0");
    dots.forEach((d, k) => d.toggleAttribute("data-current", k === i));
  };

  // Tab onto a link in the frame peeking at the edge: the browser counts a
  // partly visible link as in view and leaves the rail where it is, the link
  // cut off at the screen's edge (P5-QA-01). So a frame the keyboard enters
  // is brought whole into the rail, snapped as a swipe leaves it, and the
  // counter moves with it at once. Sideways only: where the page itself
  // stands is the browser's, and src/motion/focus.ts's, to settle. Keyboard
  // focus only (:focus-visible): a tap focuses a link too, and moving the
  // rail between its press and its click would send the click elsewhere.
  const onFocus = (e: FocusEvent) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !el.matches(":focus-visible")) return;
    const frame = el.closest<HTMLElement>(".featured-item");
    const i = frame ? frames.indexOf(frame) : -1;
    if (!frame || i < 0) return;
    cancelAnimationFrame(raf);
    // After the browser's own focus scroll, if it made one.
    raf = requestAnimationFrame(() => {
      const r = frame.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      if (r.left < box.left - 1 || r.right > box.right + 1) {
        const pad = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        list.scrollTo({ left: list.scrollLeft + r.left - box.left - pad, behavior: still ? "instant" : "smooth" });
      }
      show(i);
    });
  };

  const start = () => {
    // The frame in view is the one more than half on screen, in the rail.
    io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) show(frames.indexOf(e.target as HTMLElement));
      },
      { root: list, threshold: 0.55 },
    );
    frames.forEach((f) => io!.observe(f));
    list.addEventListener("focusin", onFocus);
    show(0);
  };
  const stop = () => {
    io?.disconnect();
    io = null;
    cancelAnimationFrame(raf);
    list.removeEventListener("focusin", onFocus);
    dots.forEach((d) => d.removeAttribute("data-current"));
  };
  const sync = () => (mq.matches ? io || start() : stop());
  mq.addEventListener("change", sync);
  sync();
}
