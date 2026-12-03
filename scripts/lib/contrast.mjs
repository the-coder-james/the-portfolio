// WCAG contrast maths and the palette pairing model for src/styles/global.css.
//
// The palette is one block of --t-* declarations in `:root`. Every pairing
// below occurs in the components: paper text, the dark theatre bands, labels
// on fills, and UI boundaries (SC 1.4.11).
//
// Shared by scripts/check-contrast.mjs (CLI report) and tests/static/*.

/** "#abc" | "#aabbcc" | "#aabbccdd" -> [r, g, b] in 0..255 (alpha ignored) */
export const hex2rgb = (h) => {
  let s = h.replace("#", "");
  if (s.length === 3) s = [...s].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};

export const rgb2hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** `pct`% of `a` over (100 - pct)% of `b`, like color-mix(in srgb, a pct%, b). */
export const mix = (a, pct, b) => {
  const x = hex2rgb(a), y = hex2rgb(b);
  return rgb2hex(x.map((v, i) => (v * pct + y[i] * (100 - pct)) / 100));
};

/** Relative luminance (WCAG 2.x). */
export const luminance = (h) =>
  hex2rgb(h)
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);

/** WCAG contrast ratio, 1..21. */
export const ratio = (a, b) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/**
 * Parse the palette out of global.css: the --t-* hex declarations of the
 * first `:root` block. Returned as `{ paper: {...} }` -- one named theme, so
 * the reports read the same way they did when there were two.
 */
export function parsePalette(css) {
  const t = {};
  const m = css.match(/(^|\n)\s*:root\s*\{([^}]*)\}/);
  if (m) for (const d of m[2].matchAll(/--t-([\w-]+):\s*(#[0-9a-fA-F]{3,8})\b/g)) t[d[1]] = d[2];
  return { paper: t };
}

const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v);

/**
 * Every pairing that actually occurs in the components, by role. `fg` / `bg`
 * name a token or are literal colours.
 */
export function pairs(t) {
  const P = [];
  const add = (label, fg, bg, min) =>
    P.push({ label, fg, bg, fgv: isHex(fg) ? fg : t[fg], bgv: isHex(bg) ? bg : t[bg], min });
  // Text on the paper and its alternating band (body, secondary, links, the
  // vermilion slate numbers, placeholders in ink-2).
  for (const fg of ["ink", "ink-2", "ai", "shu"]) for (const bg of ["paper", "paper-2"]) add("text", fg, bg, 4.5);
  // Text in the theatre bands and on their cards.
  for (const fg of ["on-theatre", "on-theatre-2", "ai-on-dark", "shu-on-dark"])
    for (const bg of ["theatre", "theatre-2"]) add("theatre text", fg, bg, 4.5);
  // Labels on fills: the indigo pill (and its hover), the light pill inside a
  // theatre band, the skip link.
  add("on fill", "on-ai", "ai", 4.5);
  add("on fill", "on-ai", "ai-deep", 4.5);
  add("on fill", "theatre", "on-theatre", 4.5);
  // UI boundaries (SC 1.4.11): field and button lines, focus outlines.
  add("UI 3:1", "line", "paper", 3);
  add("UI 3:1", "ai", "paper", 3);
  add("UI 3:1", "ai", "paper-2", 3);
  add("UI 3:1", "theatre-line", "theatre", 3);
  add("UI 3:1", "ai-on-dark", "theatre", 3);
  add("UI 3:1", "ai-on-dark", "theatre-2", 3);
  return P;
}

/**
 * Evaluate every pairing. A pairing whose token is missing from the palette
 * fails (ratio NaN), so a renamed or deleted token cannot slip by.
 */
export function evaluate(t) {
  return pairs(t).map((p) => {
    const r = isHex(p.fgv) && isHex(p.bgv) ? ratio(p.fgv, p.bgv) : NaN;
    return { ...p, ratio: r, ok: r >= p.min };
  });
}
