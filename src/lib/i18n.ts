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

/** A stretch of text, and its language where that is not the page's. */
export interface LangRun {
  text: string;
  lang?: Lang;
}

/**
 * Japanese script: kana and kanji (by Script, not Script_Extensions, which
 * counts Latin's middle dot "·" as Han), the CJK marks (、 。 「」 々), the
 * katakana marks (ー ・ ゠) and the full-width forms (（ ）).
 */
const JA_CHAR = String.raw`[\p{sc=Hira}\p{sc=Kana}\p{sc=Han}\u3000-\u303F\u30A0\u30FB\u30FC\uFF00-\uFFEF]`;
/**
 * A run of Japanese, across the spaces, commas and slashes English copy puts
 * between Japanese words ("振袖, 卒業袴, 留袖", "横浜たにや ぎょらん工房"), so
 * a list is voiced as one phrase. Never across anything else: "株式会社サクシス
 * (SAKUSys Inc.)" ends at the parenthesis.
 */
const JA_RUN = new RegExp(`${JA_CHAR}+(?:[ ,/]+${JA_CHAR}+)*`, "gu");
/** Punctuation alone (a stray full-width parenthesis) is not a Japanese word. */
const JA_LETTER = /[\p{sc=Hira}\p{sc=Kana}\p{sc=Han}]/u;

/**
 * Splits text on a page in `pageLang` into runs, marking the Japanese ones on
 * the English page: English copy names clients as they write themselves
 * (永峰大吾建築設計事務所), and a screen reader voices that in Japanese only
 * when it is marked lang="ja" (WCAG 3.1.2), which also sets it in the Japanese
 * face. Render each run as text -- a marked one in <span lang> -- never as
 * HTML: the text is data. The Japanese page needs no marks.
 */
export function langRuns(text: string, pageLang: Lang): LangRun[] {
  if (pageLang === "ja") return text ? [{ text }] : [];
  const runs: LangRun[] = [];
  let at = 0;
  const plain = (to: number) => {
    if (to <= at) return;
    const last = runs[runs.length - 1];
    if (last && !last.lang) last.text += text.slice(at, to);
    else runs.push({ text: text.slice(at, to) });
    at = to;
  };
  for (const m of text.matchAll(JA_RUN)) {
    if (!JA_LETTER.test(m[0])) continue;
    const i = m.index ?? 0;
    plain(i);
    runs.push({ text: m[0], lang: "ja" });
    at = i + m[0].length;
  }
  plain(text.length);
  return runs;
}
