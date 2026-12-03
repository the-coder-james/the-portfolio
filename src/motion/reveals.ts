/**
 * Reveals: every `[data-reveal="<primitive>"]` plays once, when it arrives.
 *
 * - A `[data-reveal-group]` plays its reveals as one timeline, in document
 *   order, each a beat after the last -- a chapter head's ghost then its
 *   title, a featured work's screenshot then its title.
 * - Anything else plays on its own.
 * - A reveal already in the first screen plays at once; the rest play when
 *   their top crosses 88% of the screen. The start is clamped to the page's
 *   scroll range, so a reveal near the foot of the page, whose top can never
 *   climb that far, still plays at the bottom.
 *
 * State, on the element (CSS and the tests read it):
 *   data-revealing  while it plays;
 *   data-revealed   once it has: the CSS start state no longer applies, and
 *                   the primitive's inline styles are cleared.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PRIMITIVE, isPrimitive, strokesOf } from "@/motion/primitives";

/** The beat between reveals in a group (plan: rise staggers 0.08s). */
export const STAGGER = 0.08;
/** Where on the screen a reveal's top must reach: 88% down. */
const LINE = 0.88;

const CLEAR = "opacity,transform,clipPath,filter";

/** Put every element of a reveal back to its server state. */
function settle(items: Element[]) {
  for (const el of items) {
    el.removeAttribute("data-revealing");
    el.setAttribute("data-revealed", "");
    gsap.set(el, { clearProps: CLEAR });
    const img = el.querySelector("img");
    if (img) gsap.set(img, { clearProps: "transform" });
    const strokes = strokesOf(el);
    if (strokes.length) gsap.set(strokes, { clearProps: "strokeDasharray,strokeDashoffset,visibility" });
    const labels = el.querySelectorAll("svg text");
    if (labels.length) gsap.set(labels, { clearProps: "opacity" });
  }
}

function bind(trigger: Element, items: Element[]) {
  const tl = gsap.timeline({
    paused: true,
    onStart: () => items.forEach((el) => el.setAttribute("data-revealing", "")),
    onComplete: () => settle(items),
  });
  items.forEach((el, i) => {
    const name = (el as HTMLElement).dataset.reveal;
    if (isPrimitive(name)) tl.add(PRIMITIVE[name](el), i * STAGGER);
  });

  if (trigger.getBoundingClientRect().top < innerHeight * LINE) {
    tl.play();
    return;
  }
  ScrollTrigger.create({
    trigger,
    start: `clamp(top ${LINE * 100}%)`,
    once: true,
    onEnter: () => tl.play(),
  });
}

/**
 * Bind every reveal not yet played. Call it inside a gsap.matchMedia context:
 * reverting the context (reduced motion switched on) undoes every start value
 * and kills every trigger, and the CSS start state no longer applies either.
 */
export function bindReveals(root: ParentNode = document) {
  const pending = (el: Element) => !el.hasAttribute("data-revealed");
  const grouped = new Set<Element>();

  for (const group of root.querySelectorAll("[data-reveal-group]")) {
    const items = [...group.querySelectorAll("[data-reveal]")].filter(
      (el) => pending(el) && el.closest("[data-reveal-group]") === group,
    );
    items.forEach((el) => grouped.add(el));
    if (items.length) bind(group, items);
  }
  for (const el of root.querySelectorAll("[data-reveal]")) {
    if (!grouped.has(el) && pending(el)) bind(el, [el]);
  }
}

/**
 * Undo what a revert cannot: a count interrupted mid-run holds its digits in
 * a span; put the server's text back. Every element still pending loses its
 * playing mark.
 */
export function unbindReveals(texts: Map<Element, string>) {
  for (const [el, text] of texts) if (el.textContent !== text) el.textContent = text;
  for (const el of document.querySelectorAll("[data-revealing]")) el.removeAttribute("data-revealing");
}

/** The server text of every count, taken before any runs. */
export const countTexts = (root: ParentNode = document) =>
  new Map([...root.querySelectorAll('[data-reveal="count"]')].map((el) => [el, el.textContent ?? ""]));
