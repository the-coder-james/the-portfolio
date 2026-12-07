#!/usr/bin/env node
/**
 * Captures this site's own screenshot for its entry in the Works list
 * (src/images/projects/portfolio.jpg, "the-portfolio"): the English first
 * view at 1680x934, 2x -- 3360x1868, the size and shape of the other
 * screenshots there. Re-run after a redesign, so the portfolio never shows
 * an older version of itself.
 *
 * As a returning visitor sees it, settled: reduced motion (every part as
 * served), no opening card, no consent banner, no header pill mid-swap.
 *
 * Usage: npm run preview, then `npm run shot:self`. If the preview is on
 * another port, set SHOT_URL=http://localhost:4410/the-portfolio/.
 */
import { chromium } from "playwright";
import sharp from "sharp";
import { stat } from "node:fs/promises";

const URL = process.env.SHOT_URL ?? "http://localhost:4321/the-portfolio/";
const OUT = "src/images/projects/portfolio.jpg";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1680, height: 934 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
await page.addInitScript(() => {
  sessionStorage.setItem("opening-seen", "1");
  localStorage.setItem("analytics-consent", "denied");
});
await page.goto(URL, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
// The timecode is a readout of the scroll, not part of the design's frame.
await page.addStyleTag({ content: ".timecode { display: none !important; }" });
await page.waitForTimeout(500);
const raw = await page.screenshot();
await browser.close();

await sharp(raw).jpeg({ quality: 86, mozjpeg: true }).toFile(OUT);
const { size } = await stat(OUT);
console.log(`wrote ${OUT} (3360x1868, ${Math.round(size / 1024)}KB)`);
