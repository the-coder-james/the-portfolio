// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Origin only. Astro joins `site` + `base` itself, so including the base path
  // here made every canonical and sitemap URL come out as
  // /the-portfolio/the-portfolio/.
  site: 'https://the-coder-james.github.io',
  base: '/the-portfolio/', // subpath for GitHub Pages
  // English at the root (it keeps the address the site has always had),
  // Japanese under /ja/. Both are static pages built from the same components;
  // src/lib/content.ts lays the Japanese overlays over the English JSON.
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ja'],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    // The islands are written against React's API and run on Preact through
    // its compat layer (react, react-dom and react/jsx-runtime are aliased):
    // the same components and Radix, for ~10 KB of runtime instead of React's
    // ~54 KB gzipped (the JS budget is 120 KB a page; phase 6).
    preact({ compat: true }),
    // Two pages, one per language. The i18n option writes the hreflang
    // alternates into the sitemap so a crawler pairs them.
    sitemap({
      // The 404 is served, never indexed -- it has no business in the sitemap.
      filter: (page) => !page.includes('/404'),
      i18n: { defaultLocale: 'en', locales: { en: 'en', ja: 'ja-JP' } },
    })
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Never inline a font file into the CSS. Vite inlines any asset under
      // 4 KB as base64, and most of the Japanese faces' ~120 unicode-range
      // slices are that small: they went into the render-blocking stylesheet
      // (186 KB, incompressible), downloaded by every visitor whether the
      // page used them or not. A file of its own loads only when its
      // characters are on the page.
      assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
    },
    // Packages written for React that the islands import: bundled for the
    // server render too, so the compat alias reaches them (left external,
    // Node loads them as they are and looks for a `react` that is not there).
    ssr: {
      noExternal: [
        'radix-ui', /^@radix-ui\//, 'lucide-react',
        // Radix's own React-dependent dependencies.
        '@floating-ui/react-dom', /^react-remove-scroll/, 'react-style-singleton',
        'use-callback-ref', 'use-sidecar',
      ],
    },
    resolve: {
      alias: [
        // Radix's react-use-is-hydrated imports this shim, a CommonJS backport
        // of React 18's useSyncExternalStore. Preact's compat layer has the
        // hook itself; and bundled for the dev server's render the shim threw
        // ("module is not defined": Vite's dev SSR does not convert CommonJS
        // in a noExternal package, the production build does).
        { find: /^use-sync-external-store\/shim(\/index\.js)?$/, replacement: 'preact/compat' },
      ],
    },
  },
  outDir: './dist' // default, but explicit for clarity
});
