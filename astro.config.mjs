// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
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
    react(),
    // Two pages, one per language. The i18n option writes the hreflang
    // alternates into the sitemap so a crawler pairs them.
    sitemap({
      // The 404 is served, never indexed -- it has no business in the sitemap.
      filter: (page) => !page.includes('/404'),
      i18n: { defaultLocale: 'en', locales: { en: 'en', ja: 'ja-JP' } },
    })
  ],
  vite: {
    plugins: [tailwindcss()]
  },
  outDir: './dist' // default, but explicit for clarity
});
