#!/usr/bin/env node
/**
 * Renders the share cards -- what LinkedIn, Slack, X and LINE show when the
 * portfolio is linked -- one per language, 1200x630:
 *
 *   public/og-image.png     the English page's
 *   public/og-image-ja.png  the Japanese page's (BaseHead derives the name)
 *
 * Composed on the live page from the live page's own parts -- the catch, the
 * eyebrow, the signature, the hero's storyboard and its caption -- with the
 * site's stylesheet and fonts, so a card cannot drift from the design: the
 * page is loaded, its body replaced by the card, and the card photographed.
 *
 * Usage: npm run preview, then `npm run og`. If the preview is on another port
 * (4321 taken by a dev server, say), point at it with
 * OG_URL=http://localhost:4410/the-portfolio/.
 */
import { chromium } from "playwright";
import sharp from "sharp";
import { stat } from "node:fs/promises";

const BASE = process.env.OG_URL ?? "http://localhost:4321/the-portfolio/";
const CARDS = [
  { lang: "en", path: "", out: "public/og-image.png" },
  { lang: "ja", path: "ja/", out: "public/og-image-ja.png" },
];

/** The card: the page's own parts, laid out for 1200x630 with its tokens. */
const CARD_CSS = `
  html, body { margin: 0; background: var(--t-paper); }
  .og {
    box-sizing: border-box; width: 1200px; height: 630px; padding: 64px 72px 56px;
    display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 64px; align-items: stretch;
    color: var(--t-ink); background: var(--t-paper);
  }
  .og-copy { display: grid; grid-template-rows: auto 1fr auto; min-width: 0; }
  .og-eyebrow { margin: 0; font-family: var(--font-mono); font-size: 15px; letter-spacing: 0.16em; color: var(--t-ink-2); }
  .og-eyebrow b { font-weight: 400; color: var(--t-shu); margin-right: 14px; }
  .og-catch { align-self: center; margin: 0; font-family: var(--f-display); font-weight: 500; line-height: 1.12; letter-spacing: -0.01em; font-size: 76px; }
  :lang(ja) .og-catch { font-size: 58px; line-height: 1.45; letter-spacing: 0.04em; }
  .og-catch span { display: block; white-space: nowrap; }
  .og-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; }
  .og-sign { width: 230px; color: var(--t-ink); }
  .og-sign svg { display: block; width: 100%; height: auto; }
  .og-url { margin: 0 0 6px; font-family: var(--font-mono); font-size: 14px; letter-spacing: 0.06em; color: var(--t-ink-2); }
  .og-frame { margin: 0; display: grid; align-content: start; gap: 12px; min-height: 0; }
  .og-frame .hero-frame-label { font-size: 13px; }
  /* The storyboard's own 4:5, whatever the caption's length: taller, it
     slices its sides (the left-hand measurement was cut off). */
  .og-window { aspect-ratio: 4 / 5; border: 1px solid var(--t-rule); background: var(--t-paper-2); overflow: hidden; }
  .og-window svg { display: block; width: 100%; height: 100%; }
`;

const browser = await chromium.launch();
for (const card of CARDS) {
  // Reduced motion: every part as served, nothing mid-reveal. No opening
  // card, no consent banner: a returning visitor who has chosen.
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  await page.addInitScript(() => {
    sessionStorage.setItem("opening-seen", "1");
    localStorage.setItem("analytics-consent", "denied");
  });
  await page.goto(BASE + card.path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  await page.evaluate((css) => {
    const $ = (s) => document.querySelector(s);
    const catchEl = $("#home-title");
    // The catch as its phrases (the Japanese one is already split; the
    // English one breaks after its comma, as the hero sets it).
    const phrases = catchEl.querySelectorAll("span").length
      ? [...catchEl.querySelectorAll("span")].map((s) => s.textContent)
      : catchEl.textContent.split(/(?<=,)\s+/);
    const eyebrow = $(".hero-eyebrow").textContent;
    const caption = $(".hero-frame-label").outerHTML;
    const board = $(".hero-frame .storyboard").outerHTML;
    const sign = $(".site-logo-mark svg").outerHTML;
    const url = location.host.includes("localhost") ? "the-coder-james.github.io/the-portfolio" : `${location.host}${location.pathname.replace(/\/ja\/$/, "/")}`;

    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    document.body.innerHTML = `
      <main class="og">
        <div class="og-copy">
          <p class="og-eyebrow"><b>SC.01</b>${eyebrow}</p>
          <h1 class="og-catch">${phrases.map((p) => `<span>${p}</span>`).join("")}</h1>
          <div class="og-foot">
            <div class="og-sign">${sign}</div>
            <p class="og-url">${url}</p>
          </div>
        </div>
        <figure class="og-frame">${caption}<div class="og-window">${board}</div></figure>
      </main>`;
    // The header's own weight for the signature's strokes, at this size.
    for (const p of document.querySelectorAll(".og-sign path")) {
      p.setAttribute("vector-effect", "non-scaling-stroke");
      p.setAttribute("stroke-width", "2.2");
    }
    document.querySelector(".og-sign path:last-of-type")?.setAttribute("stroke-width", "3.4");
  }, CARD_CSS);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const raw = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await page.close();
  // Rendered at 2x for crisp type, delivered at exactly 1200x630 and
  // palette-compressed: several platforms fetch the card on every share.
  await sharp(raw).resize(1200, 630).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(card.out);
  const { size } = await stat(card.out);
  console.log(`wrote ${card.out} (1200x630, ${Math.round(size / 1024)}KB)`);
}
await browser.close();
