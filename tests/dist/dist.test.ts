// ST-04, ST-05: invariants of the built site, checked on both builds:
//   dist/      the production-equivalent build (no PUBLIC_GTM_ID);
//   dist-e2e/  the e2e build (PUBLIC_GTM_ID=GTM-QATEST0), which the browser
//              tests run against.
// Build first: `npm run build && npm run build:e2e` (npm run test:dist does both).
// QA_DIST="a,b" overrides the directories (used by the mutation checks).
import { beforeAll, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  glassInCss, islandNesting, langInfo, loadDist, missingPreloads, offBaseUrls, ogImage, sitemapUrls,
} from "../../scripts/lib/dist.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const dirs = (process.env.QA_DIST ?? "dist,dist-e2e").split(",").map((d) => path.resolve(ROOT, d.trim()));
const SITE = "https://the-coder-james.github.io/the-portfolio/";

for (const dir of dirs) {
  const name = path.basename(dir);
  // dist-e2e is the only build made with a GTM ID; its expectations differ.
  const gtmId = name === "dist-e2e" ? "GTM-QATEST0" : null;

  describe(`${name}/`, () => {
    let d: Awaited<ReturnType<typeof loadDist>>;
    beforeAll(async () => {
      if (!existsSync(path.join(dir, "index.html"))) throw new Error(`${dir} is not built: run npm run build && npm run build:e2e`);
      d = await loadDist(dir);
    });

    it("ST-04 both language pages are built", () => {
      expect(d.html.length).toBeGreaterThan(0);
      expect(d.htmlJa.length).toBeGreaterThan(0);
    });

    it("ST-04 islands are never nested (depth 1), on either page", () => {
      for (const html of [d.html, d.htmlJa]) {
        const { count, max } = islandNesting(html);
        expect(count).toBeGreaterThan(0);
        expect(max).toBe(1);
      }
    });

    it("ST-04 each page names its language and points at the other", () => {
      const en = langInfo(d.html);
      const ja = langInfo(d.htmlJa);
      expect(en.lang).toBe("en");
      expect(ja.lang).toBe("ja");
      const alternates = { en: SITE, "ja-JP": `${SITE}ja/`, "x-default": SITE };
      expect(en.alternates).toEqual(alternates);
      expect(ja.alternates).toEqual(alternates);
      expect(en.canonical).toBe(SITE);
      expect(ja.canonical).toBe(`${SITE}ja/`);
    });

    it("ST-04 no font is loaded from Google's CDN", () => {
      expect((d.html + d.htmlJa + d.css).match(/fonts\.(googleapis|gstatic)\.com/g) ?? []).toEqual([]);
    });

    // GTM must never be referenced from the HTML, not even as a <noscript>
    // iframe: a visitor without script never sees the banner, so could never
    // consent to it. The only way in is ConsentStore's bundle, after grant().
    it(gtmId ? "ST-04 GTM ships only in the consent-gated bundle, never in the HTML" : "ST-04 no analytics at all without PUBLIC_GTM_ID", async () => {
      expect(d.html + d.htmlJa).not.toContain("googletagmanager");
      const bundles = await Promise.all(
        d.names.filter((n) => n.endsWith(".js")).map((n) => readFile(path.join(dir, "_astro", n), "utf8")),
      );
      const withId = bundles.filter((js) => js.includes("googletagmanager.com/gtm.js") && (!gtmId || js.includes(gtmId)));
      expect(withId).toHaveLength(gtmId ? 1 : 0);
    });

    it("ST-04 every local URL in the HTML and CSS stays under /the-portfolio/", () => {
      for (const html of [d.html, d.htmlJa]) {
        const r = offBaseUrls({ html, css: d.css });
        expect(r.htmlCount).toBeGreaterThan(0);
        expect(r.cssCount).toBeGreaterThan(0);
        expect(r.off).toEqual([]);
      }
    });

    it("ST-04 the font preloads point at files in the build", () => {
      const en = missingPreloads({ dir: d.dir, html: d.html });
      const ja = missingPreloads({ dir: d.dir, html: d.htmlJa });
      // English: body + display Latin. Japanese: only the Latin display face
      // its numbers are set in -- its Japanese slices depend on the text.
      expect(en.hrefs).toHaveLength(2);
      expect(ja.hrefs).toHaveLength(1);
      expect([...en.missing, ...ja.missing]).toEqual([]);
    });

    it("ST-04 og:image is a 1200x630 PNG in the build, the page's own language's card", async () => {
      const og = await ogImage(d);
      expect(og.url).toMatch(/\/the-portfolio\/og-image\.png$/);
      expect(og.size).toEqual({ width: 1200, height: 630 });
      // The Japanese page shares its own card (scripts/make-og-image.mjs).
      const ja = await ogImage({ dir: d.dir, html: d.htmlJa });
      expect(ja.url).toMatch(/\/the-portfolio\/og-image-ja\.png$/);
      expect(ja.size).toEqual({ width: 1200, height: 630 });
    });

    it("ST-04 og:image:alt names the owner capitalised, on both pages (P1-QA-12)", () => {
      const alt = (html: string) => html.match(/<meta property="og:image:alt" content="([^"]*)"/)?.[1];
      expect(alt(d.html)).toBe("James — Full Stack Developer");
      expect(alt(d.htmlJa)).toBe("James — フルスタックエンジニア");
    });

    it("ST-04 the sitemap lists both pages and never the 404; the 404 is noindex", async () => {
      const urls = await sitemapUrls(dir);
      expect(urls).toEqual(expect.arrayContaining([SITE, `${SITE}ja/`]));
      expect(urls.filter((u) => u.includes("404"))).toEqual([]);
      expect(d.notFound).toContain('<meta name="robots" content="noindex, follow">');
    });

    // P2-QA-08: <Picture> and getImage() render a src for every format, at
    // full size (~3300px, ~600 KB) unless given a width, and write it whether
    // or not the page uses it. src/lib/images.ts makes that src one of the
    // srcset's widths, so every image file shipped is one a page can load.
    it("ST-04 every image in _astro/ is referenced by a page, a script or the CSS, and none is over 400 KB", async () => {
      const images = d.names.filter((n) => /\.(avif|webp|jpe?g|png)$/.test(n));
      expect(images.length).toBeGreaterThan(0);
      const scripts = await Promise.all(d.names.filter((n) => n.endsWith(".js")).map((n) => readFile(path.join(dir, "_astro", n), "utf8")));
      const text = [d.html, d.htmlJa, d.notFound, d.css, ...scripts].join("\n");
      expect(images.filter((n) => !text.includes(n))).toEqual([]);
      const sizes = await Promise.all(images.map(async (n) => ({ n, kb: Math.round((await stat(path.join(dir, "_astro", n))).size / 1024) })));
      expect(sizes.filter((x) => x.kb > 400)).toEqual([]);
    });

    it("ST-05 no gradient text, glass or glow ships", () => {
      const g = glassInCss(d.css);
      expect(g.gradientText).toBe(0);
      expect(g.retiredSelectors).toEqual([]);
      expect(g.backdropFilter).toEqual([]);
    });
  });
}
