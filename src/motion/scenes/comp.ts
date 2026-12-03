/**
 * Method, comp to code: the sheet beside the four steps plays the method on
 * one real build.
 *
 *   01 Read       the guides and measurements sweep in over blank paper
 *   02 Structure  each component is boxed and named, in reading order
 *   03 Build      the real screenshot fills in behind the lines, region by
 *                 region: the header, the first view, the rest
 *   04 Verify     the lines fall back and the widths it was checked at appear
 *
 * Where the sheet is sticky beside the steps (PC), the steps scrub it: each
 * step's passage plays its part, forwards and back, and the step being read
 * is marked (data-active). Elsewhere it plays once, on arrival.
 *
 * Before it plays the sheet is blank paper (the CSS start state, scoped like
 * every other: global.css, Motion); as served it is the finished sheet.
 * Played through, it rests on step 04 -- the lines faint behind the build.
 */
import { gsap } from "gsap";

/** The screenshot's regions, as the share of its height above each one's foot. */
const REGIONS = [83 / 667, 0.6, 1];

export function compTimeline(sheet: HTMLElement) {
  const picture = sheet.querySelector(".comp-sheet-frame picture");
  const svg = sheet.querySelector(".comp-redlines");
  const read = sheet.querySelector('[data-step="read"]');
  const structure = sheet.querySelector('[data-step="structure"]');
  const verify = sheet.querySelector('.comp-verify');
  const tl = gsap.timeline({ defaults: { ease: "power2.inOut" } });

  if (svg) tl.set(svg, { opacity: 1 }, 0);
  // 01 Read: one sweep, left to right, as the eye reads a comp.
  if (read) tl.fromTo(read, { clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1 }, 0);

  // 02 Structure: each box drawn from its top-left corner, then its name.
  if (structure) {
    const boxes = [...structure.querySelectorAll("rect")];
    const labels = [...structure.querySelectorAll("text")];
    const step = 1 / Math.max(1, boxes.length);
    boxes.forEach((box, i) => {
      tl.fromTo(box, { clipPath: "inset(0% 100% 100% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: step }, 1 + i * step);
      if (labels[i]) tl.fromTo(labels[i], { opacity: 0 }, { opacity: 1, duration: step * 0.6 }, 1 + (i + 0.4) * step);
    });
  }

  // 03 Build: the screenshot fills in behind the lines, region by region.
  if (picture) {
    tl.set(picture, { opacity: 1 }, 0);
    tl.fromTo(picture, { clipPath: "inset(0% 0% 100% 0%)" }, { clipPath: `inset(0% 0% ${100 - REGIONS[0] * 100}% 0%)`, duration: 0.3 }, 2);
    tl.to(picture, { clipPath: `inset(0% 0% ${100 - REGIONS[1] * 100}% 0%)`, duration: 0.35 }, 2.33);
    tl.to(picture, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.3 }, 2.7);
  }

  // 04 Verify: the lines fall back behind the build; the checked widths.
  if (svg) tl.to(svg, { opacity: 0.22, duration: 0.5 }, 3);
  if (verify) {
    tl.set(verify, { opacity: 1 }, 3);
    tl.fromTo(verify.children, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.25, stagger: 0.12, ease: "power2.out" }, 3.2);
  }
  return tl;
}

/** Steps scrub the sheet (it is sticky beside them). */
export function scrubComp(sheet: HTMLElement, steps: HTMLElement) {
  const items = [...steps.querySelectorAll<HTMLElement>(":scope > .method-step")];
  const tl = compTimeline(sheet);
  let active = -1;
  const mark = (p: number) => {
    const i = Math.min(items.length - 1, Math.floor(p * items.length));
    if (i === active) return;
    active = i;
    items.forEach((el, k) => el.toggleAttribute("data-active", k === i));
  };
  tl.pause();
  gsap.to(tl, {
    progress: 1,
    ease: "none",
    scrollTrigger: {
      trigger: steps,
      start: "top 65%",
      end: "bottom 65%",
      scrub: 0.6,
      onUpdate: (self) => mark(self.progress),
      onToggle: (self) => {
        if (!self.isActive && self.progress === 0) items.forEach((el) => el.removeAttribute("data-active"));
      },
    },
  });
  steps.classList.add("is-scrubbed");
  return () => {
    steps.classList.remove("is-scrubbed");
    items.forEach((el) => el.removeAttribute("data-active"));
  };
}

/** The sheet plays its four steps once, when it arrives (narrower screens). */
export function playComp(sheet: HTMLElement) {
  const tl = compTimeline(sheet);
  tl.pause();
  tl.timeScale(1.1);
  tl.eventCallback("onStart", () => sheet.setAttribute("data-revealing", ""));
  tl.eventCallback("onComplete", () => {
    sheet.removeAttribute("data-revealing");
    sheet.setAttribute("data-revealed", "");
    // Played through, everything but the faint lines is as served (the CSS
    // start state no longer applies at data-revealed): the end values
    // (opacity 1, clip-path inset(0%), translate(0, 0), and the
    // transform-origin GSAP gives an SVG element) come off. The lines'
    // opacity stays -- resting faint behind the build is step 04 itself.
    const done = sheet.querySelectorAll(
      ".comp-sheet-frame picture, .comp-redlines [data-step], .comp-redlines [data-step] *, .comp-verify, .comp-verify > *",
    );
    // None has a style of its own as served (Method.astro), and clearProps
    // leaves the transform-origin GSAP writes on an SVG element.
    gsap.set([...done], { clearProps: "all" });
    done.forEach((el) => el.removeAttribute("style"));
  });
  if (sheet.getBoundingClientRect().top < innerHeight * 0.75) {
    tl.play();
    return;
  }
  gsap.timeline({ scrollTrigger: { trigger: sheet, start: "clamp(top 75%)", once: true, onEnter: () => tl.play() } });
}
