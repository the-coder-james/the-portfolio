"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  analyticsConfigured,
  deny,
  getConsent,
  grant,
  initConsent,
  onConsentSettings,
  type Consent,
} from "@/components/common/tsx/ConsentStore";

/**
 * Cookie consent banner.
 *
 * Shown only when a decision has not been made and a container is actually
 * configured -- a banner asking about analytics that do not exist is worse than
 * no banner. Accept and Decline are given equal visual weight: a prominent
 * Accept beside a buried Decline is a dark pattern and, under GDPR, not valid
 * consent.
 *
 * Rendered last in the body and dismissible by keyboard. It is a complementary
 * region rather than a dialog: it does not trap focus or block the page, since
 * declining is a single click and the site works either way.
 *
 * The footer's "Cookie settings" reopens it, so a choice can be changed or
 * withdrawn as easily as it was made. Reopened, it says what the current
 * choice is and takes focus, since the visitor just asked for it.
 *
 * It is server-rendered, pending: the inline head script (layout.astro) marks
 * html.consent-ask when no choice is stored, and CSS shows the pending banner
 * only then. So it paints with the page instead of popping in once this
 * island hydrates -- late on a slow phone, where it was the page's largest
 * paint (LCP 9s, phase 6) -- and a visitor who has chosen never sees it.
 * Hydrated, it takes over: visible is decided here from then on.
 *
 * A tap on the pending banner, before this island has hydrated (about a
 * second on a slow phone), is not lost: the head script hears it through the
 * buttons' data-consent, hides the banner at once and leaves the choice on
 * <html>, and initConsent() carries it out here -- so GTM still loads only
 * from grant(), once this code runs, and Decline loads nothing at all.
 */
export interface CookieStrings {
  label: string;
  text: string;
  grantedNote: string;
  deniedNote: string;
  decline: string;
  accept: string;
}

/** Space kept between a focused control and the banner or the header. */
const GAP = 16;

export function CookieBanner({ strings: t }: { strings: CookieStrings }) {
  // null: not decided yet (the server render, and the first client render it
  // hydrates); then true or false.
  const [visible, setVisible] = useState<boolean | null>(null);
  const [current, setCurrent] = useState<Consent>("unset");
  const firstButton = useRef<HTMLButtonElement>(null);
  const bannerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Re-injects GTM for a visitor who already accepted on a previous visit.
    initConsent();
    setVisible(analyticsConfigured && getConsent() === "unset");
    return onConsentSettings(() => {
      if (!analyticsConfigured) return;
      setCurrent(getConsent());
      setVisible(true);
    });
  }, []);

  // Reopened on request: move focus into the banner.
  useEffect(() => {
    if (visible === true && current !== "unset") firstButton.current?.focus();
  }, [visible, current]);

  // The banner does not block the page, so a control tabbed to under it must
  // be scrolled clear of it (SC 2.4.11). --banner-h is how much of the bottom
  // of the screen it covers; focused controls carry it as scroll-margin-bottom
  // (global.css). Cleared when the banner goes.
  useLayoutEffect(() => {
    const el = bannerRef.current;
    if (visible !== true || !el) return;
    const root = document.documentElement;
    const sync = () => root.style.setProperty("--banner-h", `${Math.max(0, Math.ceil(window.innerHeight - el.getBoundingClientRect().top))}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener("resize", sync);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sync);
      root.style.removeProperty("--banner-h");
    };
  }, [visible]);

  // The CSS margin covers most controls, but Chrome leaves a partly visible
  // one (a tall textarea, say) where it is. After the browser's own focus
  // scroll, lift whatever is still under the banner clear of it, never so far
  // that its top goes behind the header.
  //
  // Not a control in a scene that places the page for its own controls
  // ([data-places-focus], the pinned Works reel: src/motion/scenes/scene.ts
  // spells the same selector). There a scroll runs the scene, not the
  // control: the lift moved the reel on a frame under the focused link. The
  // reel leaves the banner's height free and brings the frame round itself.
  useEffect(() => {
    if (visible !== true) return;
    let raf = 0;
    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      const banner = bannerRef.current;
      if (!(el instanceof HTMLElement) || !banner || banner.contains(el) || el === document.body) return;
      if (el.closest("[data-places-focus]")) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const overlap = box.bottom + GAP - banner.getBoundingClientRect().top;
        if (overlap <= 0 || box.bottom <= 0) return;
        const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
        const dy = Math.min(overlap, box.top - navH - GAP);
        if (dy > 0) window.scrollBy({ top: dy, behavior: "instant" });
      });
    };
    document.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("focusin", onFocus);
    };
  }, [visible]);

  if (!analyticsConfigured || visible === false) return null;

  const choose = (fn: () => boolean | void) => () => {
    const mustReload = fn() === true;
    setVisible(false);
    setCurrent("unset");
    // Withdrawing after GTM ran: reload so nothing of it stays in the page.
    if (mustReload) window.location.reload();
  };

  return (
    <aside
      ref={bannerRef}
      className="cookie-banner"
      role="complementary"
      aria-label={t.label}
      data-pending={visible === null ? "" : undefined}
    >
      <p className="cookie-banner-text">
        {t.text}
        {current === "granted" && ` ${t.grantedNote}`}
        {current === "denied" && ` ${t.deniedNote}`}
      </p>
      <div className="cookie-banner-actions">
        <button type="button" className="cookie-btn" data-consent="denied" onClick={choose(deny)} ref={firstButton}>
          {t.decline}
        </button>
        <button type="button" className="cookie-btn cookie-btn-accept" data-consent="granted" onClick={choose(grant)}>
          {t.accept}
        </button>
      </div>
    </aside>
  );
}
