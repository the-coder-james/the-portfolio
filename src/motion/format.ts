/**
 * The pure parts of the motion layer: no DOM, no GSAP, so they are unit tested
 * on their own (tests/unit/motion.test.ts).
 */

/** A figure split around its number: "10+" -> { prefix: "", value: 10, suffix: "+" }. */
export interface CountParts {
  prefix: string;
  value: number;
  decimals: number;
  /** "1,200": the source groups thousands, so the count does too. */
  grouped: boolean;
  suffix: string;
}

/**
 * The number a `count` reveal runs up to, and what stays fixed around it.
 * Null when the text holds no number (the element is then left alone).
 */
export function parseCount(text: string): CountParts | null {
  const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/s.exec(text.trim());
  if (!m) return null;
  const [, prefix, num, suffix] = m;
  const value = Number(num.replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const decimals = num.includes(".") ? num.split(".")[1].length : 0;
  return { prefix, value, decimals, grouped: num.includes(","), suffix };
}

/** The text of a count at `n` (0..value), in the source's own shape. */
export function formatCount(parts: CountParts, n: number): string {
  const fixed = n.toFixed(parts.decimals);
  const [int, dec] = fixed.split(".");
  const body = parts.grouped ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : int;
  return `${parts.prefix}${dec ? `${body}.${dec}` : body}${parts.suffix}`;
}

/** Seconds of "film" per screen of scroll: the runtime the timecode reads. */
export const SECONDS_PER_SCREEN = 12;
export const FPS = 24;

const two = (n: number) => String(n).padStart(2, "0");

/**
 * A film timecode, HH:MM:SS:FF at 24 fps, for a scroll position: every
 * screen scrolled is SECONDS_PER_SCREEN of runtime.
 */
export function timecode(scrollY: number, screen: number): string {
  const seconds = screen > 0 ? (Math.max(0, scrollY) / screen) * SECONDS_PER_SCREEN : 0;
  const frames = Math.floor(seconds * FPS);
  const ff = frames % FPS;
  const s = Math.floor(frames / FPS);
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}:${two(ff)}`;
}
