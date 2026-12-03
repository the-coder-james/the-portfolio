# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server (Astro on localhost:4321)
npm run build     # Production build → dist/
npm run preview   # Preview production build locally
npm run og        # Regenerate public/og-image.png; needs `npm run preview`
                  # (OG_URL=http://localhost:<port>/the-portfolio/ if not on :4321)

npm test               # Everything below, in order
npm run check:types    # astro check, fails on warnings
npm run test:static    # Vitest: palette contrast, source invariants, JA overlay shape, image set
npm run test:unit      # Vitest: ConsentStore, the content layer, the Works filters, the motion helpers
npm run test:dist      # Builds dist/ and dist-e2e/, then checks both builds
npm run test:e2e       # Builds dist-e2e/ (test GTM ID), then Playwright on :4410
npm run check:contrast # Contrast report for src/styles/global.css
npm run check:source   # Source invariants + advisory unused-code report
```

Node 20 (`.nvmrc`). Dependencies install with **yarn** (the deploy workflow runs
`yarn install --frozen-lockfile`); keep `package-lock.json` in step with
`npm install --package-lock-only` after changing dependencies. There is no
linter. Tests: Vitest (`tests/static`, `tests/unit`, `tests/dist`) and Playwright
(`tests/e2e`, against `astro preview` of `dist-e2e/` on port 4410). Mark a
known, unfixed defect as `test.fail` / `it.fails` with its ID, so fixing it
flips the test; none are open now.

Generated audits, reviews and reports (UI/UX, QA, security, privacy) go in
`docs/reports-audits/` as `YYYY-mm-dd_[type]-report.md`. That directory is
gitignored; never write a report to the repo root or commit one.

## The revamp ("Quiet Cinema")

The site is being rebuilt in phases, one commit per phase, on stacked
`revamp/phase-N-*` branches. The plan lives in
`docs/reports-audits/2026-12-03_revamp-plan-report.md` (gitignored, local).

- Phase 0 (done): new copy, Japanese drafts, featured works, signature.
- Phase 1 (done): foundation -- palette, type, both language routes, the
  content layer, every section as plain static markup.
- Phase 2 (done): the static build -- images through astro:assets, the hero
  frame, the Works featured rows and filterable index, Method's comp sheet,
  the Message rows, the Journey rail.
- Phase 3 (done): the motion system -- GSAP + ScrollTrigger, Lenis on PC, the
  five primitives, the scrubs, the timecode (no SplitText; see Motion).
- Phase 4: the cinematic scenes (opening, hero dolly, Works reel, Method's
  comp-to-code, Journey strip).
- Phase 5: separate SP variants for Hero, Works and Method; the SP bottom bar.
- Phase 6: QA; Phase 7: OG images, README, ship.

The design brief behind every choice: quiet confidence; a bilingual page for
Japanese and international readers alike; faithful execution (a designer's
comp built exactly) as the claim; a method-first way of working; cinematic
motion; only a trace of the owner (no portrait); exploring the work as the
main action. The Gunpla manual theme and dark mode are gone for good.

## Architecture

**Astro + React + Tailwind v4**, deployed to GitHub Pages at
`https://the-coder-james.github.io/the-portfolio/` (base path `/the-portfolio/`).
Static output -- there is no server at runtime.

### Two languages, one page each

English is at the base path, Japanese at `/ja/` (Astro `i18n`,
`prefixDefaultLocale: false`). `src/pages/index.astro` and
`src/pages/ja/index.astro` both render `components/page/Page.astro` with a
`lang`. Neither page redirects to the other: the English page *offers* the
Japanese one to a browser that prefers Japanese (`.ja-hint`), never forces it.

- `BaseHead.astro` writes canonical, `hreflang` alternates (en, ja-JP,
  x-default = en), `og:locale` and its alternate. All with the trailing slash:
  GitHub Pages redirects the slashless directory URLs.
- The language switch in the header keeps the reader's place: it links to the
  same section (`#id` of the scroll-spy's current section) on the other page.
  Its accessible name starts with its visible text ("JP 日本語で読む").
- `src/lib/i18n.ts` holds the language list, BCP 47 tags and `routeFor(lang)`.

### Content: JSON, laid over per language

`src/lib/content.ts#getContent(lang)` is the only way components read content.

- The English JSON in `src/assets/` is the source. `src/assets/ja/` holds
  **overlays carrying only translated keys**, merged by `overlay()`:
  objects key by key (keys the base lacks are ignored), arrays of objects by
  index, arrays of strings replaced whole, a primitive only by one of the same
  type. A missing Japanese string falls back to English; URLs, image paths and
  ids exist once, in English. `tests/static/i18n.test.ts` enforces the shape.
- `ja/_meta.json` is the translation's metadata: status (`draft` until a
  native proofread, then `proofread`), conventions, a glossary, and review
  notes for the proofreader. Any string added to the JA files after the
  translation pass gets a review note saying so.
- Derived, never typed: the "sites shipped" KPI is the count of distinct
  `siteurl`s in `projectlist.json`, and About's "Projects Shipped" stat shows
  the same number; years professional is `now - user.professional`.
- `works.featured.json` lists the eight featured works by English title: the
  most recent personal projects (provider 2) first, then the most recent client
  work. Every project still appears in the full index.
- `method.json` is the four-step Method chapter.
- About, Experience and Works data keep the shape they always had; new copy
  goes in new keys (`data.json`'s `hero`, `message`, `ui`).
- Islands get only the strings they render, passed as props from Astro. Never
  import a language file into an island.

### Page structure: one scrolling page

Seven sibling `<section>`s inside `<main>`, ids in `CHAPTERS`
(`src/lib/content.ts`): `home`, `message`, `works`, `method`, `about`,
`journey`, `contact`. The page is the only vertical scroller; nothing in a
section is clipped or scrolled inside a box of its own
(`tests/e2e/layout.spec.ts` checks every section at a dozen sizes in both
languages). The hero is one screen: on PC its spacing, catch, frame and KPI
numbers are bounded by the screen's height (`svh`) too, so the KPI strip is
above the fold down to a 1366x640 laptop (`tests/e2e/hero.spec.ts`). Contact
is at least one screen, so landing on `#contact` can put its top at the top
of the screen.

The hero frames one real site (`content.heroWork`: the first featured client
work with a live URL), captioned like a cinema marquee ("Now showing"); its
image is the only eager, high-priority one on the page. The screenshot
*covers* a box taller than it is wide, so it is painted at the box's height
times its own aspect ratio, far wider than the column: `Hero.astro` derives
its `sizes` from that (and the box's bounds in `global.css`), and offers
widths up to 1920 (a 1440x900 screen at 2x). Change the box, change both.

Works: the eight featured works are editorial rows in the theatre band -- a
large screenshot beside the text, sides alternating, two columns only from
1024px (a long Japanese title needs the room) -- and below them the full index,
the `WorksIndex` island (`client:idle`):

- search (title + description) and three `FilterSelect` boxes (Platform,
  Role, Via). Within a box values are alternatives (OR); boxes narrow each
  other (AND); each option counts what choosing it would show against the
  search and the *other* boxes. The rules live in `src/lib/works.ts`, shared
  with its unit tests. Applied values show as removable chips; the status line
  (`role="status"`) says "Showing n of m". A control that removes itself
  hands focus on first, never to `<body>`: a chip to the next chip (the last
  to the box it came from), "Clear filters" to the first box, the search's
  clear button to the search field. No match shows "No projects match." and
  a "Clear search and filters" button.
- the search, the boxes, the view toggle and the status need script, so
  without it they are hidden (`html:not(.js)`); every row still shows and
  opens.
- a link to a github.com repository reads "View on GitHub" (`ui.works.viewCode`,
  `isCodeLink()` in `src/lib/works.ts`), everywhere else "Visit site".
- list view (the default): every row is a native `<details>`, its summary the
  row's columns on fixed tracks shared by every row (so they line up,
  `tests/e2e/layout.spec.ts`), its body the screenshot, description and link.
  It opens without script, and its lazy image loads only when opened.
- grid view: cards with the screenshot, meta, description and link.
- a phone shows 8 at a time with "Show more" (focus goes to the first new
  item). The server renders all 40 and cannot know it is on a phone, so CSS
  trims the first render to 8 and shows the button on a phone when script
  runs (`.js .works-browser:not([data-batched])`); the island then batches
  the same way. Trimming only after hydration collapsed the page under a
  reader who had landed on a section below. Without script all 40 show.

Method sets the steps beside the "comp sheet": the `method.wireframeProject`
screenshot under one SVG of redlines in the screenshot's own 1200 x 667
units -- guides and measurements (`data-step="read"`), component boxes and
labels (`data-step="structure"`) -- for Phase 4 to draw step by step. On a
wide screen the sheet is sticky beside the steps. The labels are sized in
those units, so they scale with the sheet, but grow in units as the sheet
narrows (`max(26px, calc(68.3px - 8.22cqi))`, the frame is the container): 13px
painted on PC, never under ~11px on a phone. Each sits clear of every other
label and dimension at every size (positions in `Method.astro` use `dy` in
em for that; `tests/e2e/method.spec.ts`). Each step's one-word label
sits above its `<h3>`, outside it and `aria-hidden`: the title already holds
the word.

Message runs the method sentence in three very faint rows behind its lines
(`--t-ghost-faint`, aria-hidden). Journey hangs its stages on a rail: one
continuous line drawn by the list (`.journey-list::before`), not by each
stage, so it never breaks between them.

Each chapter (not the hero) opens with `ChapterHead.astro`: a slate ("SC.03"),
the real `<h2>` in the page's language, and the same word in the *other*
language set huge and faint behind it -- the "bilingual mirror". The ghost is
`aria-hidden` and carries its own `lang`, so it gets the right face. On the
English page the hero's Japanese catch stands beside the English one,
vertically, as the same mirror; on the Japanese page the catch itself is set
vertically (tategaki) on PC, one phrase per column (split after each 、).

**SP (phone) is 767px and below** (`SP_QUERY` in `src/hooks/useMediaQuery.ts`).
Its complement is Tailwind's `md:` (min-width 768px). Never use `sm:` for the
phone/PC split: sm is 640px, which is still phone-width here.

`components/header/Header.tsx` is a header of plain `<a href="#section">`
links. The browser does the scrolling (smooth via `html{scroll-behavior}`),
the history entry and the focus start point. The header adds:

- a scroll-spy (an IntersectionObserver on a zero-height band at mid-screen)
  that marks the current section with `aria-current`. It never writes the
  hash. Message has no header entry, so nothing is marked while it is read;
- `--nav-h`, measured at runtime;
- landing on a hash (placed instantly, and the sequential-focus start reset to
  the top, WCAG 2.4.3); legacy hashes from the previous site canonicalised with
  replaceState: `#projects` -> `#works`, `#skills` -> `#about`,
  `#experience` -> `#journey`;
- the phone menu: the nav itself, opened over the page by `.menu-toggle`
  (`aria-expanded`, Escape closes and returns focus). Open, it is modal: the
  skip link, `main` and the footer are `inert` (Tab cycles through the header
  and the menu), `html.menu-open` stops the page scrolling under it, and
  crossing to PC width closes it. A link inside releases the page
  synchronously, before the browser follows it. Without script it never
  closes, so CSS shows it as a row instead: `.js` is set on `<html>` by an
  inline head script, and only `.js` hides the closed menu and shows the
  button. That wrapped no-script header is not fixed on phones (it sits at
  the top and scrolls away, and `--nav-h` is 0 there), since nothing measures
  it.

On PC the header bar is one row at every width in both languages: logo,
links and CTA never wrap inside themselves, the nav never takes a second row,
and 768-1023px tightens the gaps so the longer Japanese labels fit at 768
(`tests/e2e/header.spec.ts` sweeps the widths). The bar is opaque paper.

Layout rules that are easy to break:

- Sections align to the very top of the screen and pad themselves clear of the
  fixed header, so `html` has **no scroll-padding**. Focusable *controls* carry
  `scroll-margin-top` (SC 2.4.11) -- never sections: they have `tabindex="-1"`
  as link targets, and a margin there lands every section a header-height low.
  Controls also carry `scroll-margin-bottom` of `--banner-h`, the part of the
  screen the consent banner covers while it shows (see Analytics).
- Sections are `overflow-x: clip` and nothing else. Never `overflow: hidden`
  on a section: it makes a scroll container, which breaks the sticky and
  scroll-driven scenes later phases add.

**Sections are deliberately NOT passed into a React component as slots.**
Astro's React adapter hands slot content to React as an opaque HTML string via
`dangerouslySetInnerHTML`, with `StaticHtml.shouldComponentUpdate` pinned to
`false`; a nested `<astro-island>` defers on its ancestor's `ssr` flag and waits
for an `astro:hydrate` event dispatched from DOM nodes the ancestor's own mount
then replaces. Keeping the sections as plain Astro markup keeps island nesting
depth at 1. If you restructure the page, check `dist/index.html` and
`dist/ja/index.html` still have no nested islands (`tests/dist` does).

- **Never use `client:visible`.** Islands must be hydrated before the reader
  reaches them. Use `client:idle` below the fold, `client:load` for the header.
  (`client:media` is fine: Phase 5 uses it for the PC/SP variants.)
- Anything shown at a motion start value is marked `data-reveal` (or
  `data-scrub`) and gets its start state from the scoped rules in the Motion
  block of `global.css` -- never from a plain rule (see Motion).

### Motion: `src/motion/`

GSAP + ScrollTrigger, and Lenis on PC, started once per page by the
`<script>` in `layout.astro` (`startMotion()` in `src/motion/index.ts`). Not an
island: it reads the server's markup and adds no nesting.

- **Reveals** play once, on arrival. Mark an element
  `data-reveal="rise|ink|wipe|draw|count"` (`primitives.ts`); a
  `data-reveal-group` plays its reveals as one timeline, 0.08s apart, in
  document order. Display type takes `displayReveal(lang)` (`src/lib/i18n.ts`):
  Latin rises out of a mask, Japanese inks in. `rise` masks with the element's
  own clip-path, held still at the element's final box plus `RISE_BLEED`
  (0.3em, for ascenders and descenders) while it climbs its whole height: a
  multi-line heading is never painted over what lies below it. Keep the bleed
  in em, never a share of the box (a share grows with the line count).
  SplitText is not used, because its line split re-breaks Japanese (kinsoku,
  `auto-phrase`); a line that should rise on its own is its own element.
  `draw` keeps each stroke `visibility: hidden` until its turn (a round cap
  paints a zero-length dash). A `count` with no number in it ("∞") rises.
  A reveal in the first screen plays at once; the rest at 88% of the screen,
  clamped to the scroll range so one near the foot still plays. When it ends
  every inline style is cleared and it carries `data-revealed`: the finished
  page is exactly the server's markup. `data-revealing` marks one playing
  (`settle()` in the e2e helpers waits on it, and on `html[data-motion]`).
- `count` keeps assistive technology right: while it runs the digits are
  `aria-hidden` and the real figure is beside them in `.sr-only`. A year never
  counts (the hero's "since" KPI rises).
- **Scrubs** follow the scroll and reverse with it: `data-scrub="drift"` (the
  Message rows, via `--drift`) and `data-scrub="rail"` (the Journey rail, via
  `--rail-draw`).
- **Start states** live only in the Motion block of `global.css`, under
  `@media (prefers-reduced-motion: no-preference)` and
  `html.js:not(.motion-off)`, and stop applying at `[data-revealed]`. So no
  script, reduced motion, and a module that never arrives (the inline timer in
  `layout.astro` sets `.motion-off` when `html` has no `data-motion` after 3s)
  all show the page as served. The inline script also sets `.motion-off` at
  once when the module script fails to load (an `error` event: blocked,
  offline, 404, refused by a policy). The 3s timer is kept for a chunk that is
  only slow: on a slow link the ~48 KB gzipped chunk queues behind the HTML,
  CSS and fonts for over a second, and a shorter timer would take the motion
  from exactly those readers, while a failed chunk no longer waits at all
  (MO-06, MO-06b). `html[data-motion]` is `on`, `reduced` or
  `late` (the module came after `.motion-off`; it then binds nothing).
  Reduced motion switched on mid-visit reverts everything (`gsap.matchMedia`).
  Print (and save as PDF) shows every reveal as served and hides the timecode
  (`@media print` in the Motion block, MO-15).
- **Lenis** (`smooth.ts`): only at `SMOOTH_QUERY` (PC width, fine pointer,
  motion welcome), imported on demand, so a phone never downloads it. Its
  `anchors` option stays off: header links, the skip link and hash changes are
  the browser's own jumps (history entry, focus start point). A key, a focus
  change, an in-page link or a hash change ends Lenis's glide first, or the
  glide drags the page back (`tests/e2e/motion.spec.ts` MO-10/11).
- **Focus landing** (`focus.ts`, with or without Lenis or motion): after a Tab
  moves focus and the browser's scroll has come to rest, a control still
  outside its scroll margins is scrolled inside them. With CSS smooth
  scrolling, Chrome's caret reveal for a text field cancels the smooth focus
  scroll after a frame, leaving a field just below the fold there (and Chrome
  leaves a tall textarea partly out of view even when it scrolls at once).
  Tab only: clicks and scripted focus place the page themselves (MO-16).
- **Refresh**: a change in the page's height re-measures the triggers with
  `ScrollTrigger.refresh(true)` only. A plain `refresh()` scrolls to the top
  and back to measure, which cancels a smooth scroll in progress (a phone nav
  link stopped thousands of pixels short when a font slice landed mid-way).
- The timecode (`.timecode`, PC only, `aria-hidden`) is a readout of the scroll
  (12 s of "film" per screen), not motion: it runs under reduced motion too.
- Tempo: at most one moving thing per screen besides the timecode; no bounce,
  no elastic. Pinned, scrubbed scenes are Phase 4.
- Weight: GSAP + ScrollTrigger is ~48 KB gzipped, Lenis ~6 KB (PC only).

### Theming: Quiet Cinema, one light theme

All of it lives in `src/styles/global.css`.

- `@theme` -- the font family tokens, and nothing else structural.
- `@theme inline` -- colour utilities, each pointing at a `--t-*` var.
- `:root` -- the palette as plain `--t-*` hex declarations, plus **role
  variables** (`--c-bg`, `--c-fg`, `--c-fg-2`, `--c-line`, `--c-link`,
  `--c-signal`, `--c-focus`, ...) that components use. `.band-theatre` swaps
  the roles for the dark bands (Works' featured block, Contact).

Palette: washi paper `--t-paper`, its band `--t-paper-2`, sumi ink `--t-ink`,
secondary `--t-ink-2`, indigo `--t-ai` (the one brand colour; labels on it are
`--t-on-ai`), vermilion `--t-shu` (a signal only: slate numbers, the current
nav dot -- never a fill), and the theatre tokens. Ratios in the token comments
are measured; `scripts/lib/contrast.mjs` holds the pairing model and
`tests/static/contrast.test.ts` enforces it. Re-measure if you change a token.

No glass (`backdrop-filter`), no glows, no gradient text.

### Type: self-hosted, never from Google's CDN

| Role | English page | Japanese page |
| :-- | :-- | :-- |
| Display (h1-h4, big numbers) | Cormorant Garamond | Cormorant Garamond for Latin, then Shippori Mincho B1 |
| Body | IBM Plex Sans | Noto Sans JP |
| Labels, numerals in UI | IBM Plex Mono | IBM Plex Mono |

The face follows the `lang` of the element, not the page: `[lang|="ja"]` and
`[lang|="en"]` set `--f-body` / `--f-display`, so a ghost word in the other
language gets its own face. Japanese stacks name the Latin face first, as
Japanese typesetting does. Use the tokens (`var(--font-*)`, `--f-*`), never a
family name: `tests/static/source.test.ts` fails on a family named outside
`@theme`.

Japanese text: `line-break: strict` (kinsoku), and display copy breaks between
phrases with `word-break: auto-phrase` so 2015年 or ピクセル never split.
Headings track at 0.04em. A heading never splits a katakana word where the
word fits (`tests/e2e/i18n.spec.ts`); Japanese featured-work titles are sized
to their card (container units) so ネクストレベルホールディングス fits from
390px, and the Works index's row titles, which read as headings, are sized to
their column the same way (an inner span measured against the outer). Body copy may break inside a word: that is ordinary Japanese
typesetting. On a phone the Japanese hero catch reads across, one phrase per
line, each phrase `nowrap` and sized to fit 360px.
Display numbers use lining figures (Cormorant's default old-style figures read
as letters).

The faces are self-hosted through Fontsource, imported in `layout.astro`.
**Never load fonts from fonts.googleapis.com**: the request hands the visitor's
IP to Google before the consent banner has been answered, which is exactly what
the GTM gate below exists to prevent. The Japanese faces ship as ~120
unicode-range slices each, so a page downloads only the slices it uses. The
English page preloads Plex Sans and Cormorant (Latin); the Japanese page only
Cormorant -- its Japanese slices cannot be predicted.

### Analytics: GTM behind a consent gate

Off unless `PUBLIC_GTM_ID` is set. Without it the loader and the banner both
no-op, so local dev and any build lacking the variable ship no analytics at
all. Production reads it from the `PUBLIC_GTM_ID` repository secret, passed to
`yarn build` in the deploy workflow.

**GTM is injected from `ConsentStore.ts` after the visitor accepts -- never from
a tag in the HTML.** Loading it in the head and asking afterwards is not
consent; it is a notice shown after the data has already gone. That includes
GTM's usual `<noscript>` iframe: without script the banner never renders, so
that visitor can never consent. The store is a module-level
`useSyncExternalStore`: each Astro island is its own React root, so a context
in one island cannot reach another.

- `grant()` writes localStorage and injects the loader; `deny()` writes and
  injects nothing. `initConsent()` re-injects on later visits for someone who
  already accepted, so they are not asked twice.
- Consent can be withdrawn as easily as given (GDPR Art. 7(3)): once a choice
  exists, the footer's "Cookie settings" (`ConsentSettingsButton`) reopens the
  banner. Declining after a grant clears the `_ga*` / `_gcl*` cookies and
  reloads, since a running GTM cannot be unloaded.
- `trackEvent()` is a no-op without consent -- events are dropped, not queued,
  or a later grant would leak what a declining visitor did.
- The only custom event is `contact_submit` from `ContactForm`, carrying
  `has_email` and no field values.
- Accept and Decline share a size and shape; only the fill differs. A banner
  that makes declining harder is not valid consent under GDPR.
- The banner and the footer button take their strings as props, in the page's
  language.
- The banner does not block the page, so it must never cover the focused
  control (SC 2.4.11): while it shows it sets `--banner-h` on `<html>`, which
  controls use as `scroll-margin-bottom` and the footer as extra bottom
  padding (so the last controls can scroll clear), and a `focusin` handler
  lifts anything still under it. It has no Escape-to-dismiss on purpose: an
  explicit choice is the point.

### Components

- `components/page/Page.astro` -- the page, per language.
- `components/sections/*.astro` -- one per section, plus `ChapterHead.astro`.
- `components/header/Header.tsx`, `components/contact/ContactForm.tsx`,
  `components/common/tsx/{CookieBanner,ConsentSettingsButton,ConsentStore}` --
  the islands and their store.
- `components/works/WorksIndex.tsx` -- the Works index island;
  `components/projects/FilterSelect.tsx` -- its multi-select filter box (Radix
  Popover + an ARIA listbox; its words come in as `strings`). Radix comes from the single `radix-ui` package; there is no shadcn.
- `images/signature.svg` -- an invented signature (never the owner's real
  one), three centre-line strokes in writing order, inlined in About so it can
  be drawn with stroke-dashoffset.

### Images: astro:assets, nothing derived committed

Project screenshots live in `src/images/projects/` (~3300px sources, build
inputs only). `src/lib/images.ts` resolves a data path ("projects/moe.jpg") to
its source, and astro:assets (sharp) writes AVIF + WebP at the widths each
layout asks for, at `QUALITY` (55): `<Picture>` in Astro components,
`imageSet()` for islands (srcsets passed as props). A cold build spends about
a minute on images; Astro caches them in `node_modules/.astro`.

- `<Picture>` and `getImage()` render a plain `src` for every format, at the
  source's full size unless given a `width`, and write it to the build even
  when nothing uses it (an AVIF `<source>` never does): ~600 KB a file. So
  every call takes its `widths` and `width` from `pictureWidths()` /
  `imageSet()`, which make the src the middle srcset width (a mid-width WebP
  fallback, the same file as that entry). `tests/dist` fails on any image in
  `_astro/` that no page, script or stylesheet names, and on any over 400 KB.
- Never read a property of an image's metadata (`meta.width`, `meta.src`):
  Astro's proxy marks the original as used on any read and copies it into the
  build (~31 MB for all of them). Use `size(meta)`, which reads a clone.
- Every file in `src/images/projects/` is bundled, and one no project uses is
  copied as-is, so the folder holds exactly what `projectlist.json` names
  (`tests/static/images.test.ts`). A screenshot for a project not yet listed
  waits in `src/images/unlisted/`.
- Every image has a described alt ("Screenshot of {title}", translated) and
  width/height; only the hero's loads eagerly (`tests/e2e/works.spec.ts`).

### Path alias

`@/` maps to `src/`.
