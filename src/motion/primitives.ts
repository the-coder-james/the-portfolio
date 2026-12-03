/**
 * The five motion primitives every reveal on the page is made of, so the
 * motion reads as one hand's work (plan 4.8). Each takes an element marked
 * `data-reveal="<name>"`, puts it at its start value at once, and returns the
 * animation that takes it to its natural state; reveals.ts places them on a
 * timeline and plays it when the element arrives.
 *
 * The CSS start state (global.css, "Motion") only hides an element until its
 * primitive takes over; the primitive sets its own start values, and when the
 * reveal ends reveals.ts clears every inline style it set, so a finished
 * element is exactly the server's markup.
 */
import { gsap } from "gsap";
import { formatCount, parseCount } from "@/motion/format";

export const PRIMITIVES = ["rise", "ink", "wipe", "draw", "count"] as const;
export type Primitive = (typeof PRIMITIVES)[number];

/**
 * How far rise's mask reaches past the element's box on every side, so
 * ascenders, descenders and an italic overhang are not cut. In em, not a
 * share of the box: a share grows with the line count, and under a
 * three-line heading it reached into the paragraph below.
 */
export const RISE_BLEED = 0.3;

/**
 * rise: the element climbs out of a mask at its own final box, expo.out.
 *
 * The mask is the element's own clip-path, moved against its translate so the
 * window stays where the element ends up: no wrapper in the markup. The
 * element starts its whole height (and the bleed) low, so it starts wholly
 * outside the window and its top line is the first to come in; the window
 * never moves, so nothing is painted below the box's bleed at any moment,
 * however many lines the element holds. A line of text is still best as a
 * line in the markup (each message line, each hero phrase is its own
 * element), so Japanese keeps its kinsoku and phrase breaks: SplitText's line
 * detection would cut the text into inline blocks and re-break it.
 */
export function rise(el: Element) {
  const bleed = RISE_BLEED * parseFloat(getComputedStyle(el).fontSize);
  const from = (el as HTMLElement).offsetHeight + 2 * bleed;
  // At translate y the window, in the element's own (moving) box, is the
  // final box plus the bleed, shifted up by y. Both ends tween with the same
  // ease, so the window holds still on screen at every frame.
  const mask = (y: number) => `inset(${-bleed - y}px ${-bleed}px ${y - bleed}px ${-bleed}px)`;
  return gsap.fromTo(
    el,
    { opacity: 1, y: from, clipPath: mask(from) },
    { y: 0, clipPath: mask(0), duration: 0.9, ease: "expo.out" },
  );
}

/** ink: Japanese display type bleeds in like ink on washi -- blur and opacity. */
export const ink = (el: Element) =>
  gsap.fromTo(el, { opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)", duration: 1.1, ease: "power2.out" });

/** wipe: an image uncovers left to right, the picture settling as it does. */
export function wipe(el: Element) {
  const tl = gsap.timeline();
  tl.fromTo(el, { opacity: 1, clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1, ease: "power3.inOut" });
  const img = el.querySelector("img");
  if (img) tl.fromTo(img, { scale: 1.08 }, { scale: 1, duration: 1.4, ease: "power3.out" }, 0);
  return tl;
}

/** Strokes a pen draws, in document order (which is writing order). */
export const strokesOf = (el: Element) => [...el.querySelectorAll<SVGGeometryElement>("path, line, polyline, polygon, rect, circle")];

/**
 * draw: every stroke of an SVG drawn in turn by stroke-dashoffset, at a
 * pen's speed -- a long stroke takes longer -- with a lift between strokes.
 *
 * Each stroke stays hidden until its turn. The dash offset alone does not
 * hide it: a round linecap paints even a dash of no length, so every stroke
 * waiting its turn showed a dot where it starts -- and the closing dot, a
 * stroke of three units, showed whole for the entire draw.
 *
 * `data-draw="sketch"` (the hero's storyboard, two dozen strokes): the strokes
 * overlap, a designer sketching rather than a pen signing, so the whole
 * drawing takes under two seconds; its labels (<text>) settle in last.
 * `speed` scales a signature's pace (the opening signs in under a second).
 */
export function draw(el: Element, { speed = 1 }: { speed?: number } = {}) {
  const tl = gsap.timeline();
  const strokes = strokesOf(el);
  const labels = [...el.querySelectorAll("text")];
  const sketch = (el as HTMLElement).dataset.draw === "sketch";
  gsap.set(strokes, { visibility: "hidden" });
  if (labels.length) gsap.set(labels, { opacity: 0 });
  tl.set(el, { opacity: 1 });
  let at = 0;
  for (const s of strokes) {
    const len = s.getTotalLength();
    const duration = sketch ? gsap.utils.clamp(0.25, 0.8, len / 700) : gsap.utils.clamp(0.12, 1.8, len / 500) / speed;
    tl.set(s, { visibility: "visible" }, at);
    tl.fromTo(
      s,
      { strokeDasharray: `${len} ${len + 1}`, strokeDashoffset: len },
      { strokeDashoffset: 0, duration, ease: sketch ? "power2.out" : "power1.inOut", immediateRender: true },
      at,
    );
    at += sketch ? 0.04 : duration + 0.15 / speed;
  }
  if (labels.length) tl.to(labels, { opacity: 1, duration: 0.4, stagger: 0.08, ease: "power1.out" }, ">-0.2");
  return tl;
}

/**
 * count: a figure runs up from zero, in the source's own shape ("10+").
 *
 * While it runs, the visible digits are aria-hidden and the real figure sits
 * beside them for assistive technology: a screen reader's cursor arriving at
 * the number scrolls it in, which starts the count, and must not read "0".
 * Before and after, the element holds exactly the server's text. A value
 * with no number in it rises (see below).
 */
export function count(el: Element) {
  const text = el.textContent ?? "";
  const parts = parseCount(text);
  // Nothing to count ("∞"): it rises instead, in step with the figures
  // counting beside it, rather than popping in with no motion at all.
  if (!parts) return rise(el);
  const state = { n: 0 };
  let figure: HTMLSpanElement | null = null;
  const restore = () => {
    el.textContent = text;
    figure = null;
  };
  return gsap.to(state, {
    n: parts.value,
    duration: 1.4,
    ease: "power2.out",
    onStart() {
      figure = document.createElement("span");
      figure.setAttribute("aria-hidden", "true");
      figure.className = "count-figure";
      figure.textContent = formatCount(parts, 0);
      const real = document.createElement("span");
      real.className = "sr-only";
      real.textContent = text;
      el.replaceChildren(figure, real);
      gsap.set(el, { opacity: 1 });
    },
    onUpdate() {
      if (figure) figure.textContent = formatCount(parts, state.n);
    },
    onComplete: restore,
    // A revert (reduced motion switched on mid-count) puts the text back too.
    onInterrupt: restore,
  });
}

export const PRIMITIVE: Record<Primitive, (el: Element) => gsap.core.Animation> = { rise, ink, wipe, draw: (el) => draw(el), count };

export const isPrimitive = (name: string | undefined): name is Primitive => !!name && (PRIMITIVES as readonly string[]).includes(name);
