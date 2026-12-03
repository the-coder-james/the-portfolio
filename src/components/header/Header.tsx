import { useEffect, useLayoutEffect, useRef, useState } from "react";
import signature from "@/images/signature.svg?raw";

/**
 * The logo: the signature, as decoration inside the link (whose name is
 * logoLabel). Its own role and name are dropped, its comments too.
 */
const MARK = signature
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\s(?:role|aria-label)="[^"]*"/g, "")
  .replace("<svg ", '<svg aria-hidden="true" focusable="false" ');

interface Link {
  id: string;
  label: string;
}

export interface HeaderProps {
  /** Accessible name of the logo link (its content is the signature, decoration). */
  logoLabel: string;
  /** Section ids, first one is the hero (the logo is its control). */
  sections: string[];
  /** The nav entries, in order. */
  links: Link[];
  cta: { label: string; href: string };
  /** The pill past the first view: by then the reader has seen the work. */
  ctaLater?: { label: string; href: string };
  /** The other language's page. */
  switchTo: { href: string; short: string; label: string; hreflang: string };
  /** Offered on the English page to a reader whose browser prefers Japanese. */
  jaHint?: { href: string; label: string };
  menu: { open: string; close: string };
  navLabel: string;
}

/**
 * Hashes that used to name sections of the previous site, so old links land
 * somewhere sensible instead of naming nothing.
 */
const LEGACY: Record<string, string> = {
  projects: "works",
  skills: "about",
  experience: "journey",
};

/** The PC layout: the complement of SP_QUERY (src/hooks/useMediaQuery.ts). */
const PC_QUERY = "(min-width: 768px)";

/**
 * Make the open phone menu modal: the page it covers (the skip link, main and
 * the footer) goes inert, and the root stops scrolling (html.menu-open in
 * global.css). The consent banner is left alone: it sits above the menu, and
 * a choice there is always the visitor's to make. Idempotent.
 */
function lockPage(locked: boolean) {
  document.documentElement.classList.toggle("menu-open", locked);
  for (const el of document.querySelectorAll<HTMLElement>("body > .skip-link, body > main, body > footer")) {
    el.inert = locked;
  }
}

/**
 * The fixed header over the one scrolling page.
 *
 * Every entry is a plain <a href="#section">: the browser does the scrolling,
 * the history entry and the focus start point, and every other in-page link
 * works the same way without knowing this component exists. What this adds:
 * a scroll-spy that marks the section being read (aria-current, never the
 * hash), the --nav-h measurement sections pad themselves against, a language
 * switch that keeps the reader's place, and the phone menu.
 */
export function Header({ logoLabel, sections, links, cta, ctaLater, switchTo, jaHint, menu, navLabel }: HeaderProps) {
  const first = sections[0];
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(first);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // The chapter rail's tone per item, "d" (on a theatre band) or "l" (on
  // paper), one letter an item: a string, so an unchanged frame re-renders
  // nothing.
  const [tones, setTones] = useState("");

  const resolve = (hash: string): string | null => {
    const id = hash.replace(/^#/, "");
    if (sections.includes(id)) return id;
    return LEGACY[id] ?? null;
  };

  // Landing on a hash. The browser resolves a fragment once, as the document
  // loads; a legacy hash names nothing, so it is pointed at the section it
  // became (replaceState: canonicalising adds no history entry) and the
  // position placed here, instantly.
  useLayoutEffect(() => {
    const id = location.hash.replace(/^#/, "");
    const target = resolve(location.hash);
    if (!target) return;
    if (target !== id) history.replaceState(null, "", `#${target}`);
    setActive(target);

    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    const place = () => {
      const el = document.getElementById(target);
      if (el) window.scrollTo(0, target === first ? 0 : el.getBoundingClientRect().top + window.scrollY);
    };
    place();
    const raf = requestAnimationFrame(() => {
      place();
      root.style.scrollBehavior = prev;
    });

    // Landing on /#contact leaves the sequential-focus start point at the
    // target, so the first Tab would skip the skip link and the whole header
    // (WCAG 2.4.3). Reset it to the top of the document without moving focus
    // anywhere visible.
    const body = document.body;
    const had = body.hasAttribute("tabindex");
    if (!had) body.setAttribute("tabindex", "-1");
    body.focus({ preventScroll: true });
    body.blur();
    if (!had) body.removeAttribute("tabindex");

    return () => {
      cancelAnimationFrame(raf);
      root.style.scrollBehavior = prev;
    };
    // Runs once, on landing.
  }, []);

  // Later hash changes: canonicalise a legacy hash, and send every section
  // hash to its section (back/forward otherwise restore a saved position that
  // on a phone can be part way through a smooth scroll).
  useEffect(() => {
    const onHash = () => {
      const id = location.hash.replace(/^#/, "");
      const target = resolve(location.hash);
      if (!target) return;
      if (target !== id) history.replaceState(null, "", `#${target}`);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(target)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Scroll-spy: the section crossing the middle of the screen is the one being
  // read. A zero-height band at mid-screen is crossed by exactly one section at
  // any position. Never writes the hash: that would push a history entry per
  // section and hijack the back button.
  useEffect(() => {
    const els = sections.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  // Sections pad themselves clear of the header, so measure it rather than
  // trusting a constant: a wrapped row or a larger font would otherwise cover
  // the top of every section.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const header = headerRef.current;
    if (!header) return;
    const bar = header.querySelector<HTMLElement>(".site-header-bar");
    const sync = () => root.style.setProperty("--nav-h", `${Math.round((bar ?? header).offsetHeight)}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(bar ?? header);
    return () => ro.disconnect();
  }, []);

  // The phone menu is modal while open: everything outside the header is
  // inert (focus cannot reach the page covered by it, and Tab cycles through
  // the header and the menu) and the page under it does not scroll. Applied
  // in a layout effect so it lands in the same frame as the menu.
  useLayoutEffect(() => {
    if (!open) return;
    lockPage(true);
    return () => lockPage(false);
  }, [open]);

  // Escape closes it and hands focus back to its button; crossing to PC width
  // closes it (the button is gone there, and a menu left open would come back
  // on returning to a phone width).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    const pc = matchMedia(PC_QUERY);
    const onWidth = () => {
      if (pc.matches) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    pc.addEventListener("change", onWidth);
    onWidth();
    return () => {
      document.removeEventListener("keydown", onKey);
      pc.removeEventListener("change", onWidth);
    };
  }, [open]);

  // A link inside the menu closes it as the browser follows the link. The page
  // is unlocked here, synchronously, before the browser scrolls to the target
  // and moves the focus start point into it (an inert target takes neither).
  const closeForLink = () => {
    lockPage(false);
    setOpen(false);
  };

  // The bar's hairline shows once the page has moved off its top: at rest on
  // the first view the header sits on the same paper as the hero.
  // The chapter rail reads on whatever is behind it, item by item: the rail
  // is ~330px tall, and as a band's edge crosses it the items above the edge
  // are on one ground and those below on the other (one tone for the whole
  // rail left half of it unreadable for a rail's height of scroll at every
  // band edge). One hit test per item, once a frame at most, and none where
  // the rail is not shown (under 1024px).
  useEffect(() => {
    let queued = 0;
    const measure = () => {
      queued = 0;
      setScrolled(window.scrollY > 8);
      const header = headerRef.current;
      const items = header?.querySelectorAll<HTMLElement>(".chapter-rail li");
      if (!header || !items?.length || !items[0].getClientRects().length) return;
      const x = window.innerWidth - 12;
      let next = "";
      for (const li of items) {
        const r = li.getBoundingClientRect();
        const under = document.elementsFromPoint(x, r.top + r.height / 2).find((el) => !header.contains(el));
        next += under?.closest(".band-theatre") ? "d" : "l";
      }
      setTones(next);
    };
    const onScroll = () => {
      if (!queued) queued = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(queued);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  // Offer the Japanese page, never redirect to it.
  useEffect(() => {
    if (!jaHint) return;
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    setHint(langs.some((l) => l?.toLowerCase().startsWith("ja")));
  }, [jaHint]);

  // The switch keeps the reader's place: the same section on the other page.
  const switchHref = active && active !== first ? `${switchTo.href}#${active}` : switchTo.href;
  const pill = ctaLater && active !== first ? ctaLater : cta;

  return (
    <header ref={headerRef} className="site-header" data-open={open ? "true" : "false"} data-scrolled={scrolled ? "true" : "false"}>
      <div className="site-header-bar wrap">
        <a
          href={`#${first}`}
          className="site-logo"
          aria-label={logoLabel}
          aria-current={active === first ? "true" : undefined}
        >
          <span className="site-logo-mark" dangerouslySetInnerHTML={{ __html: MARK }} />
        </a>

        <nav id="site-nav" className="site-nav" aria-label={navLabel}>
          <ul>
            {links.map((l) => (
              <li key={l.id}>
                <a
                  href={`#${l.id}`}
                  aria-current={active === l.id ? "true" : undefined}
                  onClick={closeForLink}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="site-header-tools">
          <a
            className="lang-switch"
            href={switchHref}
            hrefLang={switchTo.hreflang}
            lang={switchTo.hreflang}
            // Starts with the visible "JP"/"EN" (SC 2.5.3, label in name).
            aria-label={`${switchTo.short} ${switchTo.label}`}
          >
            <span aria-hidden="true">{switchTo.short}</span>
          </a>
          <a className="btn-pill site-header-cta" href={pill.href}>
            {pill.label}
          </a>
          <button
            ref={toggleRef}
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((o) => !o)}
          >
            <span className="sr-only">{open ? menu.close : menu.open}</span>
            <span className="menu-toggle-lines" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* The chapter rail (PC): the chapters down the right edge, the one being
          read marked in vermilion. A pointer's shortcut and a sense of place;
          the nav above is the accessible way to the same links, so this is
          aria-hidden and out of the tab order. Hidden over the first view. */}
      <ol className="chapter-rail" aria-hidden="true" data-hidden={active === first ? "true" : "false"}>
        {links.map((l, i) => (
          <li key={l.id} data-tone={tones[i] === "d" ? "dark" : "light"}>
            <a href={`#${l.id}`} tabIndex={-1} data-current={active === l.id ? "true" : undefined}>
              {l.label}
            </a>
          </li>
        ))}
      </ol>

      {hint && jaHint && (
        <p className="ja-hint" lang="ja">
          <a href={switchHref} hrefLang="ja">{jaHint.label}</a>
        </p>
      )}
    </header>
  );
}
