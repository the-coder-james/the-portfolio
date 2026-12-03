/**
 * Journey as a film strip (PC): the stages side by side in one pinned screen,
 * run across by the reader's scroll. The rail becomes the strip's line, drawn
 * to the right edge of what has been seen, and each year rolls up into its
 * place as its stage comes in from the right.
 *
 * Where the strip does not fit, or on a narrower screen, Journey is the
 * vertical rail as served, drawn down the stages as they are read (`rail`).
 */
import { gsap } from "gsap";
import { fitsIn, fittedScene, navH } from "@/motion/scenes/scene";

/** Screens of scroll per stage. */
const PER_STAGE = 0.5;

/** The vertical rail, drawn down the stages as they are read. */
export function rail(list: HTMLElement) {
  gsap.fromTo(
    list,
    { "--rail-draw": 0 },
    { "--rail-draw": 1, ease: "none", scrollTrigger: { trigger: list, start: "top 75%", end: "clamp(bottom 75%)", scrub: 0.6 } },
  );
}

export function strip(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>(".journey-list");
  const view = root.querySelector<HTMLElement>(".strip-viewport");
  if (!list || !view) return () => {};
  const stages = [...list.querySelectorAll<HTMLElement>(":scope > .journey-stage")];
  const years = stages.map((s) => s.querySelector<HTMLElement>(".journey-year > span"));
  const n = stages.length;

  const fits = () => fitsIn(root, list.querySelectorAll(".journey-body"));

  return fittedScene(
    root,
    "is-strip",
    fits,
    () => {
      // The strip is full bleed, its list starting at the column's edge (the
      // viewport layer's left padding): the list's last stage ends at the
      // column's right edge when the strip has run.
      const pad = () => parseFloat(getComputedStyle(view).paddingLeft) || 0;
      const padEnd = () => parseFloat(getComputedStyle(view).paddingRight) || 0;
      const column = () => view.clientWidth - pad() - padEnd();
      const travel = () => Math.max(0, list.scrollWidth - column());
      // The rail is drawn to the screen's right edge: from the share of the
      // strip on screen at the start, to all of it at the end. Set from the
      // timeline's progress (a function-based start value on a custom
      // property was left at its end value).
      let seen = 0;
      const measure = () => (seen = Math.min(1, (view.clientWidth - pad()) / list.scrollWidth));
      const drawRail = () => list.style.setProperty("--rail-draw", String(seen + (1 - seen) * tl.progress()));
      const tl = gsap.timeline({
        onUpdate: () => drawRail(),
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root,
          start: () => `top ${navH()}`,
          end: () => `+=${Math.max(1, n - 1) * PER_STAGE * innerHeight}`,
          pin: true,
          scrub: 0.5,
          invalidateOnRefresh: true,
          onRefresh: () => {
            measure();
            drawRail();
          },
        },
      });
      tl.fromTo(list, { x: 0 }, { x: () => -travel(), duration: 1 }, 0);
      measure();
      drawRail();
      // A year rolls in as its stage's left edge crosses into the right
      // fifth of the screen; the stages on screen at the start are already in.
      stages.forEach((stage, i) => {
        const year = years[i];
        if (!year) return;
        const enter = (pad() + stage.offsetLeft - view.clientWidth * 0.8) / Math.max(1, travel());
        if (enter <= 0) return;
        tl.fromTo(year, { yPercent: 105 }, { yPercent: 0, duration: 0.08, ease: "power2.out" }, Math.min(enter, 0.92));
      });
      // After the revert (fittedScene): a year whose roll never played keeps
      // its start (yPercent 105, 2021 a line low under its title in the
      // vertical rail), and the list its zero translate.
      return () => {
        list.style.removeProperty("--rail-draw");
        gsap.set([list, ...years.filter((y): y is HTMLElement => !!y)], { clearProps: "transform" });
      };
    },
    () => rail(list),
  );
}
