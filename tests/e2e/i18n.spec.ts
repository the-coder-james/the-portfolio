// E2E-29: the two languages. Each page names its language, the switch keeps
// the reader's place, the English page offers (never forces) Japanese to a
// Japanese browser, and every heading mirrors the other language behind it.
import { expect, test } from "./helpers/fixtures";
import { go, open, settle } from "./helpers/page";

test.describe("E2E-29 two languages", () => {
  test("each page is in its own language, with its own copy", async ({ page }) => {
    await open(page, "home", "en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#home h1")).toHaveText("Your design, built to the pixel.");
    await open(page, "home", "ja");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.locator("#home h1")).toHaveText("デザインを、ピクセル単位で形に。");
    await expect(page.locator("#works h2")).toHaveText("実績");
  });

  test("the switch goes to the same section on the other page, and back", async ({ page }) => {
    await open(page, "home", "en");
    await go(page, "method");
    const toJa = page.locator(".lang-switch");
    await expect(toJa).toHaveAttribute("href", "/the-portfolio/ja/#method");
    await expect(toJa).toHaveAttribute("hreflang", "ja-JP");
    await expect(toJa).toHaveAccessibleName("JP 日本語で読む");
    await toJa.click();
    // Wait for the new page before settling: a settle straight after the
    // click can resolve in the page being left.
    await expect(page).toHaveURL(/\/the-portfolio\/ja\/#method$/);
    await settle(page);
    expect(Math.abs(await page.evaluate(() => Math.round(document.getElementById("method")!.getBoundingClientRect().top)))).toBeLessThanOrEqual(1);
    const toEn = page.locator(".lang-switch");
    await expect(toEn).toHaveAttribute("href", "/the-portfolio/#method");
    await expect(toEn).toHaveAccessibleName("EN Read this page in English");
  });

  test("at the top, the switch goes to the top of the other page", async ({ page }) => {
    await open(page, "home", "en");
    await expect(page.locator(".lang-switch")).toHaveAttribute("href", "/the-portfolio/ja/");
  });

  test("every chapter heading has the other language behind it, hidden from assistive tech", async ({ page }) => {
    await open(page, "home", "en");
    const en = await page.locator(".chapter-ghost").evaluateAll((els) => els.map((e) => ({ lang: e.getAttribute("lang"), hidden: e.getAttribute("aria-hidden"), text: e.textContent })));
    expect(en).toHaveLength(6);
    expect(en.every((g) => g.lang === "ja" && g.hidden === "true" && g.text)).toBe(true);
    await open(page, "home", "ja");
    const ja = await page.locator(".chapter-ghost").evaluateAll((els) => els.map((e) => e.getAttribute("lang")));
    expect(ja.every((l) => l === "en")).toBe(true);
  });
});

test.describe("E2E-29 the Japanese page is offered, never forced", () => {
  test.describe("a Japanese browser", () => {
    test.use({ locale: "ja-JP" });
    test("sees the offer on the English page and stays there", async ({ page }) => {
      await open(page, "home", "en");
      await expect(page).toHaveURL(/\/the-portfolio\/#home$/);
      await expect(page.locator(".ja-hint a")).toHaveText("日本語版はこちら");
    });
  });

  test.describe("an English browser", () => {
    test.use({ locale: "en-US" });
    test("is not offered it", async ({ page }) => {
      await open(page, "home", "en");
      await expect(page.locator(".ja-hint")).toHaveCount(0);
    });
  });
});

test.describe("E2E-33 Japanese headings break between phrases", () => {
  // P1-QA-02: across on a phone, the catch is one phrase per line and no
  // phrase breaks inside itself (it used to read デザイン / を、ピクセ / ル単位で形 / に。).
  for (const [width, height] of [[390, 844], [360, 740]] as const) {
    test(`the hero catch on a ${width}px phone: one line per phrase, inside the screen`, async ({ page, isMobile }) => {
      test.skip(!isMobile, "the phone's horizontal catch");
      await page.setViewportSize({ width, height });
      await open(page, "home", "ja");
      const phrases = await page.locator("#home h1 > span").evaluateAll((spans) =>
        spans.map((s) => {
          const r = document.createRange();
          r.selectNodeContents(s);
          const rects = [...r.getClientRects()].filter((x) => x.width > 0);
          return {
            text: s.textContent,
            lines: new Set(rects.map((x) => Math.round(x.top))).size,
            right: Math.max(...rects.map((x) => x.right)),
          };
        }),
      );
      expect(phrases.map((p) => p.text)).toEqual(["デザインを、", "ピクセル単位で形に。"]);
      for (const p of phrases) {
        expect(p.lines, `${p.text} is on one line`).toBe(1);
        expect(p.right, `${p.text} fits the screen`).toBeLessThanOrEqual(width);
      }
    });
  }

  // P1-QA-03: a heading never splits a katakana word across lines where the
  // word fits (body copy may: that is ordinary Japanese typesetting).
  // P2-QA-07: nor does a row title of the Works index, from 360px. P5-QA-03:
  // nor the longest featured title, ネクストレベルホールディングス, in a
  // phone's rail frame, down to 320px. At 320 an index row's title column is
  // ~180px, and the word would need ~11px type there: that row title is left
  // to break (its 14px floor) and only there.
  test("no heading splits a katakana word, 320px to 1440px", async ({ page, isMobile }) => {
    test.skip(isMobile, "widths are set explicitly");
    const splits: string[] = [];
    for (const [width, height] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [375, 667], [360, 640], [320, 568]] as const) {
      await page.setViewportSize({ width, height });
      await open(page, "home", "ja");
      const found = await page.evaluate((rows) => {
        const out: string[] = [];
        const kata = /[゠-ヿ]/;
        // The index's row titles read as headings too (P2-QA-07).
        for (const h of document.querySelectorAll(`main :is(h1, h2, h3, h4${rows ? ", .works-row-title" : ""})`)) {
          if (getComputedStyle(h).writingMode !== "horizontal-tb") continue;
          const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = n.textContent ?? "";
            const r = document.createRange();
            let prevTop: number | null = null;
            for (let i = 0; i < t.length; i++) {
              r.setStart(n, i);
              r.setEnd(n, i + 1);
              const rc = r.getClientRects()[0];
              if (!rc) continue;
              const top = Math.round(rc.top);
              if (prevTop !== null && top > prevTop + rc.height / 2 && kata.test(t[i]) && kata.test(t[i - 1])) {
                out.push(`${t.slice(Math.max(0, i - 8), i)}|${t.slice(i, i + 6)}`);
              }
              prevTop = top;
            }
          }
        }
        return out;
      }, width >= 360);
      splits.push(...found.map((f) => `${width}px ${f}`));
    }
    expect(splits).toEqual([]);
  });
});
