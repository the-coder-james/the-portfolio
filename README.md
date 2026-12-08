# the-portfolio

This is the personal portfolio of James, a full stack developer who works with PHP, React and Node.js.

**Live:** https://the-coder-james.github.io/the-portfolio/ (English) · https://the-coder-james.github.io/the-portfolio/ja/ (Japanese)

The design is "Quiet Cinema": a Japanese landing-page-style portfolio, calm and precise, in English and Japanese, with motion that plays like a film's scenes. Its claim is faithful execution: a designer's comp, built exactly. `CLAUDE.md` documents how it is built and the rules it keeps.

## Stack

- [Astro](https://astro.build) 5, with static output; the interactive parts are written with React's API and run on [Preact](https://preactjs.com) (lighter, same components)
- [Tailwind CSS](https://tailwindcss.com) v4 and [Radix](https://www.radix-ui.com) primitives
- [GSAP](https://gsap.com) with ScrollTrigger for motion, and [Lenis](https://lenis.darkroom.engineering) for smooth scrolling on desktop
- Cormorant Garamond, Shippori Mincho B1, Noto Sans JP, IBM Plex Sans and IBM Plex Mono, self-hosted through [Fontsource](https://fontsource.org)
- [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev) for tests
- GitHub Pages for hosting, deployed by GitHub Actions

## Features

- **Two languages:** English at the root, Japanese at `/ja/`, built from the same JSON (the Japanese files carry only translations). The language switch keeps your place on the page.
- **Layout:** one scrolling page: first view, message, works, method, about, journey and contact.
- **Motion:** headings, lines and screenshots reveal as they scroll into view, figures count up, the signature draws itself, and the timeline draws as you read. A running timecode in the left margin reads the scroll.
- **Scenes (desktop):** a short opening title card once per visit; the first view's storyboard (a page drawn as a designer's comp, with its measurements) sketches itself in, and holds while it draws back; the featured works run across as a pinned reel with an index; the Method chapter draws a real design comp step by step, from redlines to the finished build; the career timeline runs across as a film strip. Each scene steps aside wherever it would not fit the screen.
- **On a phone:** the featured works are a rail to swipe, the filters open as a sheet from the bottom of the screen, a bar under the thumb carries the call to action and the way back to the top, and the menu is a full-screen curtain.
- **Works:** eight featured works, then every project, searchable and filterable by platform, role and who it was built for, as a list or a grid. Each chapter heading shows the other language faintly behind it. The phone layout applies at 767px wide and below.
- **Analytics:**
  - Google Tag Manager loads only after the visitor accepts the cookie banner.
  - Consent can be withdrawn at any time from **Cookie settings** in the footer.
- **Accessibility:**
  - Without JavaScript, the page still reads, and the nav links still work.
  - With reduced motion on, nothing animates and smooth scrolling is off. Nothing on the page is ever hidden waiting for an animation that cannot run.
  - Contrast ratios are measured and tested.
  - An automated accessibility check (axe-core, WCAG A and AA) runs over both pages on desktop and phone.
- **Performance:** under 100 KB of JavaScript a page; on a mid-range phone over 4G the main content appears in under 2 seconds.

## Getting started

You need Node 20, the version pinned in `.nvmrc`.

```bash
nvm use
yarn install
yarn dev        # http://localhost:4321/the-portfolio/
```

| Command | What it does |
| :-- | :-- |
| `yarn dev` | Start the dev server |
| `yarn build` | Build the production site into `dist/` |
| `yarn preview` | Serve the production build locally |
| `yarn og` | Regenerate the share cards, one per language (`public/og-image.png`, `public/og-image-ja.png`). Needs `yarn preview` running |
| `yarn shot:self` | Recapture this site's own screenshot for its Works entry (`src/images/projects/portfolio.jpg`). Needs `yarn preview` running |
| `yarn icons` | Regenerate the PNG icons from `public/favicon.svg` |

## Tests

```bash
npx playwright install chromium   # once
yarn test                         # about 5 minutes
```

`yarn test` runs these in order:
- `astro check` for types;
- the dev server, rendering both pages;
- Vitest checks on palette contrast, source rules and the shape of the Japanese files;
- unit tests for the consent store, the content layer, the Works filters and the motion helpers;
- checks on the built output;
- Playwright on a desktop and a phone viewport, including the weight budgets and an accessibility sweep.

Each step can also be run on its own:

| Command | Runs |
| :-- | :-- |
| `yarn check:types` | `astro check` only |
| `yarn check:dev` | `astro dev` renders both pages without an error |
| `yarn test:static` | The Vitest contrast, source-rule and translation-shape checks |
| `yarn test:unit` | The unit tests (consent store, content layer, Works filters, motion helpers) |
| `yarn test:dist` | The build-output checks (builds first) |
| `yarn test:e2e` | Playwright only (builds first) |

## Content

All text and data live in `src/assets/*.json`:

| File | What it holds |
| :-- | :-- |
| `data.json` | The profile, the copy, the interface strings and the SEO metadata |
| `projectlist.json` | The project entries. The eight featured works are picked from it: the newest personal projects first, then the newest client work |
| `method.json` | The four-step Method chapter |
| `experience.json` | The career timeline |
| `contact.json` | The contact details |
| `ja/*.json` | The Japanese translations: same shape, translated strings only |
| `ja/_meta.json` | The translation's status, glossary and notes for proofreading |

Edit those files to change the content. No component needs to change. A string missing from a Japanese file falls back to English.

## Deployment

Every push to `main` runs `.github/workflows/static.yml`, which builds the site with `yarn build` and publishes it to GitHub Pages.

Analytics are optional. They are on only when the `PUBLIC_GTM_ID` repository secret holds a Tag Manager container ID. Without it, the build ships no analytics code at all.

## Project structure

```text
src/
├── assets/        content (JSON)
├── components/    page/, sections/ (Astro); header/, works/, projects/ and contact/ islands
├── hooks/
├── images/        project screenshots (sources; the build makes the AVIF/WebP), the signature
├── layout/        the page shell: fonts, metadata, analytics consent, the motion module
├── lib/           content.ts (content per language), i18n.ts, works.ts, images.ts
├── motion/        GSAP + Lenis: the reveals, scrubs and the scenes (scenes/)
├── pages/         index.astro, ja/index.astro and 404.astro
├── styles/        global.css: the palette, type and layout; the Japanese font faces
└── ui/            the phone's featured rail
scripts/           share cards, self screenshot, icons, dev check, contrast and source checks
tests/             static, unit, dist (Vitest) and e2e (Playwright)
```
