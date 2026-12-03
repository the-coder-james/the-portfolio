/**
 * The two languages of the site and where each lives.
 *
 * English is at the base path (the address the site has always had), Japanese
 * under /ja/. Neither redirects to the other: a visitor's browser language
 * only offers the other version (see Header), it never chooses for them.
 */
export const LANGS = ["en", "ja"] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);

/** The other language: the one each heading's ghost word is set in. */
export const otherLang = (lang: Lang): Lang => (lang === "en" ? "ja" : "en");

/** BCP 47 tags for <html lang>, hreflang and og:locale. */
export const LANG_TAG: Record<Lang, string> = { en: "en", ja: "ja" };
export const HREFLANG: Record<Lang, string> = { en: "en", ja: "ja-JP" };
export const OG_LOCALE: Record<Lang, string> = { en: "en_US", ja: "ja_JP" };

/** Short labels for the language switch, always written in their own language. */
export const LANG_SHORT: Record<Lang, string> = { en: "EN", ja: "JP" };

/** The page path for a language, under the base path. */
export function routeFor(lang: Lang, base: string = import.meta.env.BASE_URL): string {
  const root = base.endsWith("/") ? base : `${base}/`;
  return lang === "en" ? root : `${root}ja/`;
}

/**
 * The reveal a line of display type gets in a language (src/motion): Latin
 * type rises out of a mask, Japanese type bleeds in like ink.
 */
export const displayReveal = (lang: Lang) => (lang === "ja" ? "ink" : "rise");
