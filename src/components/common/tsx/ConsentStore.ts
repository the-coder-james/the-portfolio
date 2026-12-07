/**
 * Analytics consent.
 *
 * A module-level store read through useSyncExternalStore, for the same reason
 * ThemeProvider is one: every Astro island is its own React root, so a context
 * mounted in one island cannot reach a component in another.
 *
 * Nothing analytics-related loads until `grant()` is called. GTM is injected
 * from here rather than from a script tag in the head, which is what makes the
 * banner an actual gate instead of a notice shown after the fact -- the usual
 * mistake is to load GTM in <head> and then ask permission.
 */

import { useSyncExternalStore } from "react";

export type Consent = "granted" | "denied" | "unset";

const STORAGE_KEY = "analytics-consent";
const EVENT = "consentchange";
/** Asks the banner to reopen, so a decided visitor can change their mind. */
const SETTINGS_EVENT = "consentsettings";

/** Read once at module scope: the ID is inlined at build time. */
const GTM_ID = import.meta.env.PUBLIC_GTM_ID as string | undefined;

let injected = false;

/**
 * The choice made on this visit. Storage can refuse to hold it: Safari's
 * private mode throws on writing, and Chrome's "Block all cookies and site
 * data" throws on merely touching `localStorage` (even `typeof localStorage`
 * throws there). The choice then holds here for the visit, and the banner asks
 * again next time -- the conservative direction to fail in.
 */
let chosen: Consent = "unset";

/** Every touch of storage goes through here, and none of them throws. */
function readStored(): Consent {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "granted" || v === "denied" ? v : "unset";
  } catch {
    return "unset";
  }
}

function store(value: Consent) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Refused: `chosen` holds it for this visit.
  }
}

export function getConsent(): Consent {
  if (typeof window === "undefined") return "unset";
  return chosen !== "unset" ? chosen : readStored();
}

/**
 * Inject the GTM loader. Idempotent, and a no-op without an ID so local dev and
 * any build that has not been given one stay clean.
 */
function injectGtm() {
  if (injected || !GTM_ID || typeof document === "undefined") return;
  if (document.getElementById("gtm-loader")) return;
  injected = true;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });

  const s = document.createElement("script");
  s.id = "gtm-loader";
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
  document.head.appendChild(s);
}

function write(value: Consent) {
  chosen = value;
  store(value);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: value }));
}

export function grant() {
  write("granted");
  injectGtm();
}

/**
 * Analytics cookies GTM/GA set on the site's own host. Withdrawal removes them;
 * every domain variant is tried because a cookie can only be deleted with the
 * domain it was set on.
 */
function clearAnalyticsCookies() {
  if (typeof document === "undefined") return;
  const host = location.hostname;
  const domains = ["", host, `.${host}`];
  for (const raw of document.cookie.split(";")) {
    const name = raw.split("=")[0].trim();
    if (!/^(_ga|_gid|_gat|_gcl)/.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
    }
  }
}

/**
 * Decline, or withdraw an earlier yes -- which has to be as easy as giving it
 * (GDPR Art. 7(3)).
 *
 * Returns true when GTM was already running on this page. A loader that has
 * run cannot be unloaded, so the caller reloads to finish withdrawing; the
 * reload starts clean because nothing injects without a grant.
 */
export function deny(): boolean {
  const wasActive =
    injected || (typeof document !== "undefined" && document.getElementById("gtm-loader") !== null);
  write("denied");
  if (wasActive) clearAnalyticsCookies();
  return wasActive;
}

/** Reopen the banner from anywhere (the footer's "Cookie settings"). */
export function openConsentSettings() {
  window.dispatchEvent(new CustomEvent(SETTINGS_EVENT));
}

export function onConsentSettings(cb: () => void) {
  window.addEventListener(SETTINGS_EVENT, cb);
  return () => window.removeEventListener(SETTINGS_EVENT, cb);
}

/**
 * A choice made on the server-rendered banner before it hydrated. The head
 * script (layout.astro) hears that tap, hides the banner at once and leaves
 * the choice here, on <html>; nothing else acts on it, so GTM still loads only
 * from grant(), below. Read once, and removed.
 */
const EARLY_ATTR = "data-consent-early";

function takeEarlyChoice(): Consent {
  const root = document.documentElement;
  const v = root.getAttribute(EARLY_ATTR);
  root.removeAttribute(EARLY_ATTR);
  return v === "granted" || v === "denied" ? v : "unset";
}

/**
 * Called once on load, by the banner. Carries out a choice tapped before it
 * hydrated; otherwise re-injects for a visitor who already consented, so the
 * choice persists across visits without asking again.
 */
export function initConsent() {
  const early = takeEarlyChoice();
  if (early === "granted") grant();
  else if (early === "denied") deny();
  else if (getConsent() === "granted") injectGtm();
}

/** True when a tag manager is actually configured -- no ID, no banner. */
export const analyticsConfigured = Boolean(GTM_ID);

function subscribe(cb: () => void) {
  // A choice made in another tab is newer than this visit's.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    chosen = "unset";
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useConsent(): Consent {
  return useSyncExternalStore(subscribe, getConsent, () => "unset" as Consent);
}

/**
 * Push an event to the dataLayer, but only with consent -- queuing events for a
 * visitor who declined would leak them the moment anything later granted.
 */
export function trackEvent(event: string, params: Record<string, unknown> = {}) {
  if (getConsent() !== "granted" || !GTM_ID) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
}

declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
  }
}
