// E2E-40: Method's comp sheet. The redline labels scale with the sheet but
// are never painted under ~11px, and no label touches another label or a
// dimension (P2-QA-03: 7px on a phone, <Header /> over "83", <Logotype />
// under "788").
import { expect, test } from "./helpers/fixtures";
import { open } from "./helpers/page";

test.skip(({ isMobile }) => isMobile, "widths are set explicitly");

for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [360, 640]] as const) {
  test(`E2E-40 ${width}px: the comp sheet's labels are legible and apart`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, "method");
    const m = await page.evaluate(() => {
      const svg = document.querySelector("#method .comp-redlines")!;
      const scale = svg.getBoundingClientRect().width / 1200;
      const labels = [...svg.querySelectorAll("text")].map((t) => ({
        text: t.textContent ?? "",
        px: parseFloat(getComputedStyle(t).fontSize) * scale,
        r: t.getBoundingClientRect(),
      }));
      const hits: string[] = [];
      for (let i = 0; i < labels.length; i++)
        for (let j = i + 1; j < labels.length; j++) {
          const a = labels[i].r, b = labels[j].r;
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits.push(`${labels[i].text} x ${labels[j].text}`);
        }
      return { sizes: labels.map((l) => ({ text: l.text, px: Math.round(l.px * 10) / 10 })), hits };
    });
    expect(m.sizes.length).toBeGreaterThanOrEqual(9);
    for (const s of m.sizes) expect(s.px, `${s.text} is painted at ${s.px}px`).toBeGreaterThanOrEqual(11);
    expect(m.hits).toEqual([]);
  });
}
