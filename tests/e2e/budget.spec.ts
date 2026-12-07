// E2E-BU: the page's weight budgets (phase 6). Measured on the built files
// gzipped, as GitHub Pages serves them (astro preview does not compress).
//
// - JavaScript a page loads, hydrated and idle: under 120 KB. (React was 54 KB
//   of the 147; the islands now run on Preact through its compat layer.)
// - Render-blocking CSS: under 20 KB. The Japanese faces' ~240 @font-face
//   rules load beside it (layout.astro), never in it.
// - No font file inlined into CSS as base64: Vite inlines assets under 4 KB,
//   and the Japanese faces' small slices went into the blocking stylesheet.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect, test } from "./helpers/fixtures";
import { pathOf, settle, type Lang } from "./helpers/page";

const KB = 1024;
const onDisk = (url: string) => readFileSync(`dist-e2e${new URL(url).pathname.replace(/^\/the-portfolio/, "")}`);
const gz = (url: string) => gzipSync(onDisk(url)).length;

for (const lang of ["en", "ja"] as Lang[]) {
  test(`BU-01 ${lang}: under 120 KB of JavaScript, under 20 KB of render-blocking CSS`, async ({ page }) => {
    const scripts = new Set<string>();
    page.on("request", (r) => {
      if (r.resourceType() === "script" && new URL(r.url()).hostname === "localhost") scripts.add(r.url());
    });
    await page.goto(pathOf(lang));
    await settle(page);
    // Below-the-fold islands hydrate when idle.
    await page.waitForTimeout(1500);
    const js = [...scripts].reduce((n, u) => n + gz(u), 0);
    expect(js / KB, `JS: ${[...scripts].map((u) => u.split("/").pop()).join(", ")}`).toBeLessThan(120);

    const blocking = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLLinkElement>('head link[rel="stylesheet"]')]
        .filter((l) => !l.closest("noscript") && (l.getAttribute("media") ?? "all") !== "print" && !l.hasAttribute("onload"))
        .map((l) => l.href),
    );
    expect(blocking.length).toBeGreaterThan(0);
    const css = blocking.reduce((n, u) => n + gz(u), 0);
    expect(css / KB, `blocking CSS: ${blocking.map((u) => u.split("/").pop()).join(", ")}`).toBeLessThan(20);
  });
}

test("BU-02: no font is inlined into a stylesheet", async ({ page }) => {
  await page.goto(pathOf("en"));
  const sheets = await page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => l.href));
  for (const s of new Set(sheets)) expect(onDisk(s).toString().includes("data:font/"), s).toBe(false);
});

// P6-QA-06: each page loads the Japanese faces it sets. The English page
// sets Japanese only in display type (the ghost headings, the hero's vertical
// catch: Shippori Mincho) and in a few body-size words (the language switch,
// client names in descriptions), which take the system's Japanese face: it
// never fetches Noto Sans JP's ~240 KB of rules and slices. The Japanese page
// loads both.
for (const [lang, noto] of [["en", false], ["ja", true]] as const) {
  test(`BU-03 ${lang}: ${noto ? "loads" : "never loads"} the Japanese body face`, async ({ page }) => {
    const urls: string[] = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto(pathOf(lang));
    await settle(page);
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")));
    expect(urls.some((u) => /noto-sans-jp/.test(u)), "a Noto Sans JP file").toBe(noto);
    expect(fonts.includes("Noto Sans JP"), "Noto Sans JP in use").toBe(noto);
    // Both pages set their Japanese display type in Shippori Mincho.
    expect(fonts).toContain("Shippori Mincho B1");
    const sheets = await page.evaluate(() => [...document.styleSheets].map((s) => s.href ?? "").filter(Boolean));
    const ruleBytes = sheets.filter((s) => new URL(s).hostname === "localhost").reduce((n, s) => n + gz(s), 0);
    expect(ruleBytes / KB, `stylesheets: ${sheets.map((s) => s.split("/").pop()).join(", ")}`).toBeLessThan(noto ? 90 : 60);
  });
}
