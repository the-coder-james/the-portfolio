/**
 * Keyboard focus lands clear of the header and the consent banner: the
 * focused control ends inside its scroll margins (global.css gives every
 * control `scroll-margin-top` / `-bottom`, SC 2.4.11), the way the browser
 * places it when it scrolls at once.
 *
 * Why this is needed: with `scroll-behavior: smooth` (motion welcome),
 * Chrome starts a smooth scroll to the focused control, and a text field then
 * scrolls its caret into view, which cancels that scroll after a frame. A
 * field whose caret was just below the fold moved only far enough to show
 * the caret -- the Works search box stopped 12px below the fold at 1024x768
 * (QA P3-QA-03). Lenis is not involved: the same happens without it, and an
 * instant scroll (reduced motion) is not cut short. Chrome also leaves a tall
 * textarea partly below the fold either way. So once the browser's scroll
 * has come to rest, a control still outside its margins is brought inside
 * them, by the shortest way (never pushing its top under the header).
 *
 * Tab only -- the browser's own focus move, made between Tab's keydown and
 * its keyup. A click focuses what the reader can already see, and must not
 * move the page under the pointer; a script that moves focus (an island
 * handing it on, often with preventScroll) places the page itself. A wheel or
 * touch while we wait means the reader has moved on; nothing is done then.
 *
 * Nor is anything done for a control that scrolling cannot move: one in a
 * fixed box (the skip link, the header, a pinned scene) is where it is
 * whatever the page does. The skip link sits 8px from the top, inside its
 * own scroll margin (the header's height), and "lifting" it moved the page
 * 72px up under the reader on the first Tab. A pinned scene that places the
 * page for its own controls (the reel: data-places-focus) is left to do so.
 */
import { PLACES_FOCUS } from "@/motion/scenes/scene";

/** Focus targets that carry scroll margins (global.css, the `:focus` rule). */
const CONTROL = "a, button, input, textarea, select, summary, [tabindex]:not(section, main)";
/** Frames the scroll must hold still to count as at rest. */
const STILL_FRAMES = 3;
/** Give up waiting after this many frames (~2s): a scroll that never ends. */
const MAX_FRAMES = 120;

/** Is `el` in a fixed box (itself included), which no scroll can move? */
function isFixed(el: Element) {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    if (getComputedStyle(n).position === "fixed") return true;
  }
  return false;
}

/** Starts watching focus; returns the function that stops. */
export function keepFocusInView(): () => void {
  let tabbing = false;
  let raf = 0;

  const cancel = () => cancelAnimationFrame(raf);
  const onKeyDown = (e: KeyboardEvent) => (tabbing = e.key === "Tab");
  const onKeyUp = () => (tabbing = false);
  const onPointer = () => cancel();

  const onFocus = (e: FocusEvent) => {
    const el = e.target;
    if (!tabbing) return;
    cancel();
    if (!(el instanceof HTMLElement) || !el.matches(CONTROL)) return;
    let last = NaN;
    let still = 0;
    let frames = 0;
    const check = () => {
      if (document.activeElement !== el) return;
      const y = scrollY;
      still = y === last ? still + 1 : 0;
      last = y;
      if (still < STILL_FRAMES && ++frames < MAX_FRAMES) {
        raf = requestAnimationFrame(check);
        return;
      }
      if (el.closest(PLACES_FOCUS) || isFixed(el)) return;
      const cs = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      const top = parseFloat(cs.scrollMarginTop) || 0;
      const bottom = innerHeight - (parseFloat(cs.scrollMarginBottom) || 0);
      let dy = 0;
      if (box.top < top) dy = box.top - top;
      else if (box.bottom > bottom) dy = Math.min(box.bottom - bottom, box.top - top);
      // The page's own scroll-behavior: smooth with motion, instant without.
      if (dy) scrollBy({ top: dy });
    };
    raf = requestAnimationFrame(check);
  };

  const opts = { capture: true, passive: true } as const;
  addEventListener("keydown", onKeyDown, opts);
  addEventListener("keyup", onKeyUp, opts);
  addEventListener("pointerdown", onPointer, opts);
  addEventListener("wheel", onPointer, opts);
  addEventListener("touchstart", onPointer, opts);
  addEventListener("focusin", onFocus, opts);
  return () => {
    cancel();
    removeEventListener("keydown", onKeyDown, opts);
    removeEventListener("keyup", onKeyUp, opts);
    removeEventListener("pointerdown", onPointer, opts);
    removeEventListener("wheel", onPointer, opts);
    removeEventListener("touchstart", onPointer, opts);
    removeEventListener("focusin", onFocus, opts);
  };
}
