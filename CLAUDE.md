# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server (Astro on localhost:4321)
npm run build     # Production build → dist/
npm run preview   # Preview production build locally
npm run icons     # Regenerate the PNG icons from public/favicon.svg
npm run og        # Regenerate the share cards public/og-image.png and
                  # og-image-ja.png; needs `npm run preview`
                  # (OG_URL=http://localhost:<port>/the-portfolio/ if not on :4321)
npm run shot:self # Recapture src/images/projects/portfolio.jpg (this site's
                  # Works entry) from the preview (SHOT_URL likewise)

npm test               # Everything below, in order
npm run check:types    # astro check, fails on warnings
npm run check:dev      # astro dev renders both pages, no [ERROR] in its log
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
- Phase 4 (done): the cinematic scenes -- the opening, the hero's storyboard
  and pull-back, the Works reel, Method's comp-to-code, the Journey strip,
  the header's pill swap and chapter rail (see Scenes).
- Phase 5 (done): the phone -- the featured rail, the filter sheet, the bottom
  bar, the curtain menu, Method's sticky sheet (see "On a phone").
- Phase 6 (done): QA and budgets -- Preact for React, the font split, the
  consent banner server-rendered, the accessibility sweep (see "Budgets").
- Phase 7 (done): the share cards (one per language), this site's own
  screenshot recaptured, the README.

The share cards are composed by `scripts/make-og-image.mjs` on the live page
from its own parts (the catch, the eyebrow, the signature, the storyboard and
its caption) with the site's stylesheet and fonts, so they cannot drift from
the design; `BaseHead` derives the Japanese card's name from `seo.ogImage`
(`og-image-ja.png`). Re-run `npm run og` and `npm run shot:self` after a
change to the first view.

The design brief behind every choice: quiet confidence; a bilingual page for
Japanese and international readers alike; faithful execution (a designer's
comp built exactly) as the claim; a method-first way of working; cinematic
motion; only a trace of the owner (no portrait); exploring the work as the
main action. The Gunpla manual theme and dark mode are gone for good.

## Architecture

**Astro + Preact (the React API, through `preact/compat`) + Tailwind v4**,
deployed to GitHub Pages at
`https://the-coder-james.github.io/the-portfolio/` (base path `/the-portfolio/`).
Static output -- there is no server at runtime.

The islands are written against React's API (`import ... from "react"`,
Radix, lucide) and run on Preact: `@astrojs/preact` with `compat: true`
aliases `react`, `react-dom` and `react/jsx-runtime` to Preact (~10 KB
instead of React's ~54 KB gzipped). `@types/react` stays for type-checking.
Packages written for React that the islands import must be bundled for the
server render too, or Node loads them unaliased and finds no `react`:
`vite.ssr.noExternal` in `astro.config.mjs` lists Radix, lucide and Radix's
own React dependencies -- a new one goes there, unless it is CommonJS: the
dev server's render does not convert CommonJS in a `noExternal` package (the
build does), so `yarn dev` failed with "module is not defined" while every
build test passed. `use-sync-external-store/shim` (Radix's
react-use-is-hydrated) is aliased to `preact/compat` instead, which has the
hook; `npm run check:dev` (part of `npm test`) renders both pages in dev to
catch the next one. Vitest aliases the same way
(`vitest.config.ts`). Preact hydrates sooner than React did: an island's
first effect can now run before the browser's own load-time work (see the
header's landing on a hash).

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
- The eight featured works are derived too (`pickFeatured()` in
  `content.ts`): the most recent personal projects (provider 2) first, then
  the most recent client work until there are eight. Never a typed list: a
  project added to `projectlist.json` is featured if the rule picks it. Every
  project still appears in the full index.
- `method.json` is the four-step Method chapter.
- About, Experience and Works data keep the shape they always had; new copy
  goes in new keys (`data.json`'s `hero`, `message`, `ui`).
- Islands get only the strings they render, passed as props from Astro. Never
  import a language file into an island.
- Japanese inside English copy (the project descriptions name clients as
  they write themselves: 永峰大吾建築設計事務所) is marked `lang="ja"` at
  render time: `langRuns(text, lang)` (`src/lib/i18n.ts`) splits it into
  runs, each rendered as text (a marked one in `<span lang>`), never as HTML,
  in `Works.astro` and the `WorksIndex` island alike (it takes the page's
  `lang`). The Japanese page marks nothing. `tests/e2e/i18n.spec.ts` checks
  every text node with Japanese script on the English page sits in a
  `lang="ja"` element (WCAG 3.1.2).

### Page structure: one scrolling page

Seven sibling `<section>`s inside `<main>`, ids in `CHAPTERS`
(`src/lib/content.ts`): `home`, `message`, `works`, `method`, `about`,
`journey`, `contact`. The page is the only vertical scroller; nothing in a
section is clipped or scrolled inside a box of its own (the one sideways
scroller is the phone's featured rail, below)
(`tests/e2e/layout.spec.ts` checks every section at a dozen sizes in both
languages). The hero is one screen: on PC its spacing, catch, frame and KPI
numbers are bounded by the screen's height (`svh`) too, so the KPI strip is
above the fold down to a 1366x640 laptop (`tests/e2e/hero.spec.ts`). Contact
is at least one screen, so landing on `#contact` can put its top at the top
of the screen.

The hero's frame shows no project (the owner's call): it holds a storyboard,
a page drawn the way a designer's comp is read -- column grid, wireframe,
redline measurements -- in one inline SVG (`Hero.astro`, viewBox 400 x 500,
`xMidYMin slice` so a phone's wider window shows its top), captioned like a
film's frame (`hero.frame`: "Storyboard / From comp to code / 1440 x 900").
It draws itself in with the first view (`data-reveal="draw"`,
`data-draw="sketch"`) and is `aria-hidden`; the caption carries the words.
No image is in the first view, so none loads eagerly. Keep every mark inside
the frame's top 500 x ~470: where the window is wider than 4:5 its foot is
sliced off.

The mark is the signature (`images/signature.svg`): the header's logo (in
`Header.tsx`, its strokes held at one screen weight), the opening's title
card, and About's closing signature. The favicon is its J on a sumi tile with
the vermilion closing dot (`public/favicon.svg`; `npm run icons` writes the
PNGs). The m has three humps: with two it read "Janes".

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
labels (`data-step="structure"`) -- which the comp scene draws step by step
(see Scenes); under it, the widths the build was checked at
(`method.verify`). On a wide screen the sheet is sticky beside the steps. The labels are sized in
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
That catch (the Japanese `<h1>`) is its own grid item, placed by grid area
(the right-hand column on PC, the first line on a phone), and first in the
hero's markup, so the reading order is the order it is seen (WCAG 1.3.2,
`tests/e2e/hero.spec.ts`).

**SP (phone) is 767px and below** (`SP_QUERY` in `src/hooks/useMediaQuery.ts`).
Its complement is Tailwind's `md:` (min-width 768px). Never use `sm:` for the
phone/PC split: sm is 640px, which is still phone-width here.

`components/header/Header.tsx` is a header of plain `<a href="#section">`
links. The browser does the scrolling (smooth via `html{scroll-behavior}`),
the history entry and the focus start point. The header adds:

- a scroll-spy (an IntersectionObserver on a zero-height band at mid-screen)
  that marks the current section with `aria-current`. It never writes the
  hash. Message has no header entry, so nothing is marked while it is read;
- `--nav-h`, measured at runtime (to the bar's foot). The stylesheet's value
  is the same measure -- `64px`, `56px` on a phone, plus the top safe-area
  inset -- so the first layout is the measured one and hydration moves
  nothing (`tests/e2e/header.spec.ts`; a 64px default for a 56px bar moved
  every section 8px, a layout shift on every phone's first view). Change the
  bar's height and change it there too;
- landing on a hash (placed instantly, and the sequential-focus start reset to
  the top, WCAG 2.4.3 -- again after the load event, since the browser
  focuses the fragment's section itself as loading ends, and the island can
  hydrate before that). Until then the browser's own jump to the fragment,
  before any island, is a jump: the head script sets `html.is-landing`
  (`scroll-behavior: auto`) on a URL with a hash until the load is done.
  With `html{scroll-behavior: smooth}` it was a glide through every section
  above, seconds long under a late header, and a scene built mid-glide
  could keep that place. `startMotion()` reads the page's scroll-behavior
  for ScrollTrigger without that class (ScrollTrigger reads it once, and
  turns smooth scrolling off around its refresh only if it saw it: read as
  auto, every later refresh put the reader back a pin's length short);
  legacy hashes from the previous site canonicalised with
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

### On a phone (767px and below)

The same markup as on PC, laid out for a thumb -- CSS (`global.css`, "Phone")
and small scripts, never a hidden second copy of a section (the plan's
separate `*.sp.tsx` islands were not needed once the scenes were plain GSAP
over shared markup):

- **Featured works: a rail** (`.reel .featured-list`), one frame a swipe
  (CSS scroll-snap, `scroll-snap-stop: always`, so a hard flick never skips a
  frame; no library), the next frame peeking. The page's one box that
  scrolls on its own, and only sideways: frames are as tall as their content
  (`align-content: start`, or a short frame's words fall under its
  screenshot) and `overflow-y: hidden` never cuts anything. The counter
  ("03 / 08") and dots follow the swipe (`src/ui/featured-rail.ts`, an
  IntersectionObserver in the rail; phone only, as the PC reel owns the
  counter); without script they are hidden and the rail still swipes. A frame
  the keyboard enters (`:focus-visible` only: a tap must not move the rail
  under the finger) is scrolled whole into the rail, snapped, and the counter
  moves at once -- the browser leaves a *partly* visible link (the peeking
  frame's) where it is, cut off at the edge. Sideways only: the page's
  vertical placement stays with the browser and `src/motion/focus.ts`. The
  screenshots' `sizes` say what a frame is (`calc(86vw - 34px)`), not 100vw.
  A Japanese title with katakana is never larger than its longest katakana
  run fits (`--kana-run`, no 1.125rem floor), so ネクストレベルホールディングス
  stays whole from 320px (~15px there).
- **Filters: a sheet** from the foot of the screen (`FilterSelect`'s `sheet`,
  set by WorksIndex on a phone): a modal Radix popover pinned to the foot by
  CSS (its wrapper's inline transform overridden), the page dimmed behind it,
  a Done button. The backdrop is a sibling of the Portal, never inside it:
  Radix's Portal takes exactly one child, and a second one threw and
  unmounted the whole index.
- **The bottom bar** (in `Header.tsx`, since it shares the scroll-spy and the
  pill swap): the call to action and back-to-top, under the thumb. A React
  portal mounts it at the end of `<body>` after hydration, so it comes last
  in the tab and reading order (after `main` and the footer), as it is last
  on the screen -- still the Header island's own state, no island nested; the
  server's HTML has no bar (it never shows without script). It comes in past
  60% of the first screen *and* once the scroll-spy has left the hero (so it
  never arrives still offering the first view's call), and stands aside
  (inert) for the open menu, a form field with the keyboard up, and the
  consent banner. In the section its call points at (Contact) the call stands
  down (`data-here`: hidden, keeping its place, so back-to-top does not
  move). While it shows it sets `--bar-h`. Outside the phone it is
  `display: none` -- unstyled, it sat in the page's flow and pushed every
  section down 44px.
- **The menu: a curtain** -- the whole screen under the bar, drawn down from
  the top as it opens, the chapters numbered like their slates (`.nav-no`,
  `aria-hidden`, so the link's name is the chapter's). The consent banner
  stays above it and answerable (it is never made inert), so the curtain pads
  its foot by `--banner-h` (or the home indicator): its own scroll brings the
  last link clear, and a focused link scrolls clear by its margin.
- **Method**: on a narrow screen the comp sheet sticks under the header and
  the steps scrub it, as on PC, only where a whole step fits between the
  sheet and the bottom bar; elsewhere it plays once. The sheet grows with the
  width, so the height needed does too: 750px tall up to 479px wide, 920px
  to 899px, 1020px to 1023px (the most each band needs, both languages).
  `STICKY_QUERY` in `src/motion/index.ts` and the CSS must agree
  (`tests/static/source.test.ts` compares them; `tests/e2e/scenes.spec.ts`
  sweeps the sizes). While sticky, step 04's checked widths are a stamp over
  the screenshot's foot, not a row of blank paper under the caption.
- **Edge to edge**: the viewport meta has `viewport-fit=cover`, so the page
  keeps clear of a notch and the home indicator itself: `--gutter` is at
  least the side safe-area inset + 8px (so everything in the gutter, the
  header and bar included, clears a landscape notch), the header pads its top
  by the top inset (and `--nav-h` counts to its bar's foot), and the bar, the
  filter sheet, the curtain, the consent banner and the footer pad their foot
  by the bottom inset. `tests/e2e/sp.spec.ts` emulates the insets over CDP.

On PC the header bar is one row at every width in both languages: logo,
links and CTA never wrap inside themselves, the nav never takes a second row,
and 768-1023px tightens the gaps so the longer Japanese labels fit at 768
(`tests/e2e/header.spec.ts` sweeps the widths). The bar is opaque paper.

Layout rules that are easy to break:

- Sections align to the very top of the screen and pad themselves clear of the
  fixed header, so `html` has **no scroll-padding**. Focusable *controls* carry
  `scroll-margin-top` (SC 2.4.11) -- never sections: they have `tabindex="-1"`
  as link targets, and a margin there lands every section a header-height low.
  Controls also carry `scroll-margin-bottom` of `--banner-h` + `--bar-h`, the
  parts of the screen the consent banner and the phone's bottom bar cover
  while they show (see Analytics, and "On a phone").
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
  (`client:media` is fine, though nothing needs it: the phone's layouts are
  CSS and small scripts over the same markup, never a second copy.)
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
  Never for a control in a fixed box (the skip link, the header, a pinned
  scene): no scroll can move it, and "lifting" the skip link (8px from the
  top, inside its own header-height margin) moved the page 72px per Tab
  (MO-17). Nor inside `[data-places-focus]` (the reel places its own).
- **Refresh**: a change in the page's height re-measures the triggers with
  `ScrollTrigger.refresh(true)` only. A plain `refresh()` scrolls to the top
  and back to measure, which cancels a smooth scroll in progress (a phone nav
  link stopped thousands of pixels short when a font slice landed mid-way).
  The one plain refresh is `keepPlace()` / `holdPlace()` (scenes built,
  re-fitted or torn down), which restores the reader's place itself, after
  `ScrollTrigger.sort()`: a scene rebuilt is newer than the triggers below it,
  and measured first it left them a pin short.
- The timecode (`.timecode`, PC only, `aria-hidden`) is a readout of the scroll
  (12 s of "film" per screen), not motion: it runs under reduced motion too.
- Tempo: at most one moving thing per screen besides the timecode; no bounce,
  no elastic.
- Weight: GSAP + ScrollTrigger is ~48 KB gzipped, Lenis ~6 KB (PC only).

### Scenes: `src/motion/scenes/`

Built by `startMotion()` before the reveals, in page order, inside the one
`gsap.matchMedia` context (crossing a breakpoint rebuilds them; reduced motion
reverts them), then `html[data-motion-ready]` is set (`settle()` waits for it:
pins move everything below them). `keepPlace()` keeps the section at the top
of the screen where it was across every build, so a landing on `/#journey`
stays on Journey when the pins above it appear -- and across every teardown:
`holdPlace()` measures at gsap's `matchMediaInit` (its listener is added
before ScrollTrigger is registered, so it is heard before ScrollTrigger
reverts the pins) and restores at `matchMedia`, after ScrollTrigger's
refresh. A section whose own height changed (it held the scene) comes back to
the same share of its height, not the same pixel offset, which could run past
its end (SC-11). A teardown leaves the page as served: each scene's cleanup
runs after its context's revert and clears the zero transforms and opacities
a revert leaves inline (the pull-back's, the reel track's, the years a strip
had not rolled in yet).

- **Opening** (`opening.ts`): ink bars, a 2.39:1 slit, the signature signing
  itself (`draw` at three times a pen's pace) over "since 2015", the bars
  opening; under 1.6s. Its strokes are hidden by CSS until the pen reaches
  them, so a late module never shows a finished signature that then vanishes. Decided before the first paint by
  the inline head script (`html.is-opening`): script, motion welcome, a first
  visit this session (`sessionStorage["opening-seen"]`), landing at the top.
  Never `html.opening`: `.opening { display: none }` would match `<html>`.
  A key, wheel or touch hurries it (4x), and the gesture does not also
  scroll: wheel and touchmove are stopped (Lenis included), scrolling keys
  do nothing else, so the reader arrives on the first view they asked for.
  Until the module starts the card is the loading state: the head script's
  `stop()` fades it out (`html.opening-out`, 0.4s) and marks it seen if the
  module has not started by 1.5s, on `.motion-off`, and at a 4s hard stop; a
  module starting after 1s skips the signature and only opens the bars. It
  never vanishes at a cut (SC-01). The e2e fixtures mark it seen unless a
  spec sets `opening: true`.
- **Hero** (`hero.ts`): on PC the pull-back -- `.hero-inner` pinned for 60%
  of a screen while the storyboard frame scales back and the copy recedes. Pin the content, never a section: a
  pinned box is `position: fixed`, and a link to it (the logo, `#home`)
  cannot scroll to it. `.hero` is a flex box, so `pinSpacing: true` is spelled
  out (ScrollTrigger turns it off for a flex parent).
- **Pinned scenes run only at `SCENE_QUERY`** (1024 x 600 and up, motion
  welcome) and only where their layout fits (`fittedScene()` in `scene.ts`):
  a scene adds its layout class, measures, and stands down -- the section as
  served -- when a box would end past the pinned screen; it re-checks on
  resize and when `--nav-h` or `--banner-h` change. The pinned screen is
  what the header and the consent banner leave (`100svh - --nav-h -
  --banner-h`): nothing of a frame or a stage is ever under the banner, so
  on a short laptop the reel may stand down until the banner is answered,
  then comes back (SC-10). Their layouts live in `@media screen` (print gets
  the page as served).
- **Works reel** (`reel.ts`, `.is-reel`): the featured rows side by side in
  one pinned screen, 0.6 of a screen of scroll per frame, a counter, an index
  (from 1280px) and a progress line (all `aria-hidden`; the frames hold every
  word and link). Each frame is "stacked" (screenshot across, words under in
  two columns) or "beside", in a few proportions (`--reel-text`,
  `--reel-shot`): the reel keeps the largest screenshot with which every frame
  fits. One frame is current (`data-current`) and centred, the first and last
  included (the track runs from frame 0 centred to frame n-1 centred); a
  neighbour shows only its screenshot, dimmed: its words are faded (opacity
  0, no pointer), never cut at the screen's edge, and never `aria-hidden` --
  `:focus-within` shows them. Keyboard focus (`:focus-visible`) moving into a
  frame scrolls the page to that frame's position; this is the only thing
  that places the page for a control in the reel (`data-places-focus`:
  focus.ts and the banner's lift skip it). Japanese titles are set at the
  English size; one with katakana is sized to its column by its longest
  katakana run (`data-kana-run`, `--kana-run` on `.featured-text`, so the
  reveal's element carries no inline style).
- **Method** (`comp.ts`): the sheet is blank paper (a scoped CSS start
  state), then read (guides sweep in), structure (each box drawn, then named),
  build (the screenshot fills in by region: header, first view, rest), verify
  (lines fall back, the checked widths appear). Scrubbed by the steps where
  the sheet is sticky (1024+; the step being read gets `data-active`), played
  once on arrival elsewhere. No score ring: nothing unmeasured is shown.
- **Journey strip** (`strip.ts`, `.is-strip`): the stages across, full bleed
  to the left edge and the rail's lane on the right (an inner
  `.strip-viewport`: a pin fixes the width it measures, so the pinned box
  stays the column's width), the rail drawn to the screen's edge from the
  timeline's progress, each year rolling up as its stage comes in. Its rows
  are `align-content: start`, or a shorter stage's dot falls off the rail.
  The viewport fades its edges (a mask over the gutter on the left, from a
  stage's gap inside the column to the rail's lane on the right; `.strip` is
  an inline-size container for that), so a stage leaving or waiting is never
  cut mid-word. Otherwise the vertical rail, drawn as read (`rail()`).
- **Header**: past the first view the pill reads Contact (`ctaLater`); the
  bar's hairline shows once scrolled. No hide-on-scroll: the header is the
  only nav. The chapter rail (1024+, `aria-hidden`, links out of the tab
  order) marks the chapter in the right gutter, hidden over the first view;
  it sits in the header's stacking context, so it cannot blend: the header
  reports what is behind each item (`data-tone` on every `li`, a theatre band
  or paper, one hit test per item once a frame at most), so a band's edge
  crossing the rail leaves every label readable (SC-07).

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
to their card (container units, and by their longest katakana run) so
ネクストレベルホールディングス fits from 320px, and the Works index's row titles, which read as headings, are sized to
their column the same way (an inner span measured against the outer), from
360px: at 320 that column is ~180px and the word would need ~11px, so there
it keeps its 14px floor and breaks. Body copy may break inside a word: that is ordinary Japanese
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

- One weight a face, the ones the CSS sets (400 body, 500 display and mono
  labels): every Japanese face is ~120 more `@font-face` rules. Add a weight
  only with the rule that uses it.
- The Japanese faces' rules are stylesheets of their own, one a face
  (`src/styles/fonts-ja-display.css`, Shippori Mincho;
  `fonts-ja-body.css`, Noto Sans JP; ~31 KB gzipped each), loaded beside
  the page's without blocking its first paint (`media="print"` swapped on
  load, a `<noscript>` link each without script -- one `<noscript>` a link:
  Astro hoists a link out of a `<noscript>` when it comes from an
  expression, and the sheet then blocks): until they arrive Japanese text is
  set in the system's face, then swaps. The render-blocking CSS stays under
  20 KB gzipped (`tests/e2e/budget.spec.ts`).
- Each page loads only the Japanese faces it sets: the Japanese page both;
  the English page the display face only (its ghost headings and the
  vertical catch). Its few Japanese words at body size -- the language
  switch, client names in the descriptions -- take the system's Japanese
  face (Hiragino, Yu Gothic, Noto CJK): Noto Sans JP's rules and slices
  were ~31 KB of CSS and a few font files for a handful of words (P6-QA-06,
  `BU-03`).
- No font is ever inlined into CSS (`build.assetsInlineLimit` in
  `astro.config.mjs`): Vite inlines assets under 4 KB as base64, and the
  small Japanese slices went into the blocking stylesheet.
- The pinned scenes re-check their fit when a font finishes loading
  (`fittedScene`'s `holds`), rebuilding only a layout that no longer fits.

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
- The banner is server-rendered, pending (`data-pending`), and hydrates at
  load: the inline head script marks `html.consent-ask` when no choice is
  stored, and CSS shows the pending banner only then. It paints with the
  page instead of popping in at hydration -- on a slow phone that late pop-in
  was the page's largest paint (LCP 9s). Without script it never shows (no
  choice could be made).
- A tap on the pending banner counts, though its island may hydrate a second
  later on a slow phone: the head script hears a click on a `[data-consent]`
  button inside a not-yet-hydrated island (`astro-island[ssr]`), hides the
  banner at once and leaves the choice on `<html>` (`data-consent-early`);
  the banner's `initConsent()` carries it out (`grant()` / `deny()`) when it
  hydrates. So GTM still loads only from `grant()`, and Decline loads nothing
  at all (`tests/e2e/consent.spec.ts`, UT-07).
- Every touch of storage is in a `try`: Chrome's "Block all cookies and site
  data" throws on merely reading `localStorage` (even `typeof localStorage`).
  Then the head script asks (no stored choice), and the choice holds in
  memory for the visit (`ConsentStore`'s `chosen`); the next visit asks again.
- The banner does not block the page, so it must never cover the focused
  control (SC 2.4.11): while it shows it sets `--banner-h` on `<html>`, which
  controls use as `scroll-margin-bottom` and the footer as extra bottom
  padding (so the last controls can scroll clear), the pinned scenes as room
  they leave free, and a `focusin` handler lifts anything still under it --
  except inside `[data-places-focus]` (the reel), where a scroll would run
  the scene instead of lifting the control. It has no Escape-to-dismiss on
  purpose: an explicit choice is the point.

### Budgets (phase 6)

On the built files, gzipped as GitHub Pages serves them:

- JavaScript a page loads, hydrated and idle: under 120 KB (about 99 KB on PC
  with Lenis, 93 KB on a phone). GSAP + ScrollTrigger is half of it.
- Render-blocking CSS: under 20 KB (about 13 KB). The Japanese faces' rules
  load beside it: ~31 KB on the English page (the display face only), ~62 KB
  on the Japanese page (`BU-03`).
- Lighthouse, mobile, real (DevTools) throttling: LCP ~1.7 s, CLS < 0.01
  (0 on the English page, ~0.001 on the Japanese, a font swap), in
  both languages. Use `--throttling-method=devtools`: the default simulated
  timing swung the same page between 1.9 s and 4.6 s, run to run. `astro
  preview` does not compress, so measure against a gzipping server.
- The hero's catch is never hidden for a reveal: it is the page's largest
  text and what LCP is timed by. The first visit's entrance is the opening.

`tests/e2e/budget.spec.ts` holds the JS and CSS budgets and the no-inlined-
font rule; `tests/e2e/a11y.spec.ts` runs axe-core (WCAG 2.0/2.1/2.2 A and AA)
over both pages, PC and phone, motion on and off, the banner and the phone's
menu. `@axe-core/playwright` is pinned to 4.13: 4.14 needs Node 22.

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
  one), three centre-line strokes in writing order, inlined (About, the
  header's logo, the opening) so it can be drawn with stroke-dashoffset.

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
  width/height; none is in the first view, so every one loads lazily
  (`tests/e2e/works.spec.ts`).

### Path alias

`@/` maps to `src/`.
