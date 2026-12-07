/**
 * Works, the reel (PC): the eight featured works side by side in one pinned
 * screen, the reader's vertical scroll running them across. A counter and an
 * index say which frame is showing, a line under them how far the reel has run.
 *
 * - Every frame keeps its words and its link, in document order; the
 *   counter, index and progress line are decoration (aria-hidden).
 * - One frame is current (data-current), centred in the reel; of its
 *   neighbours only the screenshot shows (global.css): their words wait,
 *   faded, never cut at the screen's edge. Faded, not hidden: assistive
 *   technology reads them, and the keyboard reaches them.
 * - Keyboard: focus moving into a frame scrolls the page to that frame (the
 *   browser cannot bring a translated box into view itself), which makes it
 *   current. This is the one thing that places the page for a control in
 *   the reel (data-places-focus: focus.ts and the consent banner's lift
 *   leave it alone), and the reel is sized clear of the header and the
 *   banner, so the frame's link lands in full view. The index is a
 *   pointer's shortcut to the same places.
 * - About 0.6 of a screen of scroll per frame (plan 4.4).
 * - It stands down (the editorial rows as served) where a frame's text would
 *   not fit the pinned screen (scene.ts).
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { fitsIn, fittedScene, navH } from "@/motion/scenes/scene";

/** Screens of scroll per frame. */
const PER_FRAME = 0.6;

export function reel(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>(".featured-list");
  const viewport = root.querySelector<HTMLElement>(".reel-viewport");
  if (!track || !viewport) return () => {};
  const frames = [...track.querySelectorAll<HTMLElement>(":scope > .featured-item")];
  const n = frames.length;
  if (n < 2) return () => {};
  const counter = root.querySelector<HTMLElement>("[data-reel-current]");
  const index = [...root.querySelectorAll<HTMLButtonElement>("[data-reel-to]")];
  const bar = root.querySelector<HTMLElement>(".reel-progress > span");

  const boxes = root.querySelectorAll(".featured-text, .featured-shot");
  const shotWidth = () => root.querySelector(".featured-shot")?.getBoundingClientRect().width ?? 0;
  /**
   * Two ways to lay a frame out (global.css): the screenshot across with the
   * words under it ("stacked", for a screen with the height), or beside them
   * ("beside", a wide short laptop), each in a few proportions. Every frame
   * must fit; of the ones that do, the reel keeps the largest screenshot.
   * None fitting, the reel stands down.
   */
  const LAYOUTS: [frame: string, prop: string, value: string][] = [
    ...["260px", "300px", "340px", "380px", "420px"].map((v): [string, string, string] => ["stacked", "--reel-text", v]),
    ...["1.75fr", "1.5fr", "1.25fr", "1.1fr", "1fr", "0.9fr"].map((v): [string, string, string] => ["beside", "--reel-shot", v]),
  ];
  const apply = (l: (typeof LAYOUTS)[number] | null) => {
    root.style.removeProperty("--reel-text");
    root.style.removeProperty("--reel-shot");
    if (!l) return void delete root.dataset.frame;
    root.dataset.frame = l[0];
    root.style.setProperty(l[1], l[2]);
  };
  const fits = () => {
    let best: (typeof LAYOUTS)[number] | null = null;
    let widest = 0;
    for (const l of LAYOUTS) {
      apply(l);
      const w = shotWidth();
      if (w > widest && fitsIn(viewport, boxes)) [best, widest] = [l, w];
    }
    apply(best);
    return !!best;
  };

  return fittedScene(root, "is-reel", fits, () => {
    // Frame i centred in the viewport: the track's x. Every frame has the
    // same width and gap, so the scrub's linear run passes each one centred
    // at its share of the way, the first and the last included.
    const xAt = (i: number) => (viewport.clientWidth - frames[0].offsetWidth) / 2 - (frames[i].offsetLeft - frames[0].offsetLeft);
    let current = -1;
    const show = (p: number) => {
      const i = Math.round(p * (n - 1));
      if (bar) bar.style.transform = `scaleX(${p})`;
      if (i === current) return;
      current = i;
      if (counter) counter.textContent = String(i + 1).padStart(2, "0");
      index.forEach((b, k) => b.toggleAttribute("data-current", k === i));
      frames.forEach((f, k) => f.toggleAttribute("data-current", k === i));
    };

    const tween = gsap.fromTo(
      track,
      { x: () => xAt(0) },
      {
        x: () => xAt(n - 1),
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: () => `top ${navH()}`,
          end: () => `+=${(n - 1) * PER_FRAME * innerHeight}`,
          pin: true,
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: (self) => show(self.progress),
        },
      },
    );
    const st = tween.scrollTrigger as ScrollTrigger;
    show(st.progress);
    root.dataset.placesFocus = "";

    /** The scroll position at which frame `i` is the one showing. */
    const at = (i: number) => st.start + (i / (n - 1)) * (st.end - st.start);

    // Keyboard focus only (:focus-visible): a click focuses a link the
    // reader can already see, and must not move the page under the pointer.
    const onFocus = (e: FocusEvent) => {
      const el = e.target as Element;
      const i = frames.findIndex((f) => f.contains(el));
      if (i < 0 || !el.matches(":focus-visible")) return;
      if (Math.abs(window.scrollY - at(i)) > 1) window.scrollTo({ top: at(i), behavior: "instant" });
    };
    const onIndex = (e: MouseEvent) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("[data-reel-to]");
      if (!b) return;
      window.scrollTo({ top: at(Number(b.dataset.reelTo)), behavior: "smooth" });
    };
    track.addEventListener("focusin", onFocus);
    root.addEventListener("click", onIndex);
    // Runs after the context's revert (fittedScene): the track's zero
    // translate comes off with the rest.
    return () => {
      track.removeEventListener("focusin", onFocus);
      root.removeEventListener("click", onIndex);
      delete root.dataset.placesFocus;
      index.forEach((b) => b.removeAttribute("data-current"));
      frames.forEach((f) => f.removeAttribute("data-current"));
      gsap.set(track, { clearProps: "transform" });
      if (bar) bar.style.transform = "";
      if (counter) counter.textContent = "01";
      apply(null);
    };
  },
    undefined,
    // A pure measure of the layout running (fits tries every layout and
    // keeps the best: it would rearrange the frames under the reader).
    () => fitsIn(viewport, boxes),
  );
}
