/**
 * All site content, per language.
 *
 * The English JSON in src/assets/ is the source. src/assets/ja/ holds overlays
 * of the same shape that carry only translated strings; `getContent("ja")`
 * deep-merges them over the English files (see `overlay` for the rules), so a
 * string the translation lacks falls back to English instead of breaking, and
 * URLs, image paths and ids exist in one place only.
 *
 * Everything is resolved at build time: components receive plain data, and an
 * island gets only the strings it renders, never a whole language file.
 */
import dataEn from "@/assets/data.json";
import experienceEn from "@/assets/experience.json";
import projectsEn from "@/assets/projectlist.json";
import tagsEn from "@/assets/taglist.json";
import rolesEn from "@/assets/roles.json";
import techsEn from "@/assets/techs.json";
import providersEn from "@/assets/projectprovider.json";
import contactEn from "@/assets/contact.json";
import methodEn from "@/assets/method.json";

import dataJa from "@/assets/ja/data.json";
import experienceJa from "@/assets/ja/experience.json";
import projectsJa from "@/assets/ja/projectlist.json";
import tagsJa from "@/assets/ja/taglist.json";
import rolesJa from "@/assets/ja/roles.json";
import techsJa from "@/assets/ja/techs.json";
import providersJa from "@/assets/ja/projectprovider.json";
import contactJa from "@/assets/ja/contact.json";
import methodJa from "@/assets/ja/method.json";

import { otherLang, type Lang } from "@/lib/i18n";
import type { Facet } from "@/lib/works";

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Lay a translation overlay over its base.
 *
 * - Objects merge key by key. Keys the base does not have are ignored, so an
 *   overlay can only ever translate, never add structure.
 * - Arrays of objects merge item by item, by index (same order as the base).
 * - Arrays of anything else (strings) are replaced whole by the overlay's.
 * - A primitive is replaced only by a primitive of the same type.
 */
export function overlay<T>(base: T, layer: unknown): T {
  if (layer === undefined || layer === null) return base;
  if (Array.isArray(base)) {
    if (!Array.isArray(layer)) return base;
    if (base.every(isPlainObject)) return base.map((item, i) => overlay(item, layer[i])) as T;
    return layer as T;
  }
  if (isPlainObject(base)) {
    if (!isPlainObject(layer)) return base;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(base)) out[k] = k in layer ? overlay(v, layer[k]) : v;
    return out as T;
  }
  return typeof layer === typeof base ? (layer as T) : base;
}

/** The section ids of the page, in reading order. */
export const CHAPTERS = ["home", "message", "works", "method", "about", "journey", "contact"] as const;
export type Chapter = (typeof CHAPTERS)[number];

type RawProject = (typeof projectsEn)[number];
type Named = Record<string, { name: string }>;

export interface Project {
  /** The English title: the stable key. */
  key: string;
  title: string;
  date: string;
  year: string;
  description: string;
  image: { url: string; alt: string };
  /** The live address, or null when there is none to give. */
  siteurl: string | null;
  /** Why there is no live address, when the data says. */
  reason: string | null;
  tags: string[];
  role: string;
  tech: string;
  provider: string;
  /** Built for himself (provider 2) rather than for a client. */
  personal: boolean;
  /** The ids behind tags, role and provider, for the Works filters. */
  ids: Record<Facet, string[]>;
}

const PERSONAL_PROVIDER = 2;

function resolveProject(p: RawProject, en: RawProject, names: { tags: Named; roles: Named; techs: Named; providers: Named }): Project {
  const name = (table: Named, id: number | string) => table[String(id)]?.name ?? String(id);
  const raw = p as RawProject & { "siteurl-reason"?: string };
  return {
    key: en.title,
    title: p.title,
    date: p.date,
    year: p.date.split(".")[0],
    description: p.description,
    image: p.image,
    siteurl: typeof p.siteurl === "string" && p.siteurl ? p.siteurl : null,
    reason: raw["siteurl-reason"] ?? null,
    tags: p.tags.map((t) => name(names.tags, t)),
    role: name(names.roles, p.role),
    tech: name(names.techs, p.tech),
    provider: name(names.providers, p.provider),
    personal: p.provider === PERSONAL_PROVIDER,
    ids: { tags: p.tags.map(String), role: [String(p.role)], provider: [String(p.provider)] },
  };
}

/** Distinct live addresses: the "sites shipped" count. */
export const uniqueSites = (projects: { siteurl: unknown }[]) =>
  new Set(projects.map((p) => p.siteurl).filter((u): u is string => typeof u === "string" && u.length > 0)).size;

/** Newest first, by the "YYYY.M.D" dates in the data. */
const byDateDesc = (a: Project, b: Project) => {
  const n = (d: string) => d.split(".").map(Number).reduce((acc, v, i) => acc + v * [10000, 100, 1][i], 0);
  return n(b.date) - n(a.date);
};

/** How many works the Works chapter features. */
export const FEATURED_COUNT = 8;

/**
 * The featured works, derived from the data so a new project is featured
 * without anyone editing a list: the most recent personal projects first,
 * then the most recent client work until there are eight. `projects` is
 * already newest first.
 */
export const pickFeatured = (projects: Project[]) =>
  [...projects.filter((p) => p.personal), ...projects.filter((p) => !p.personal)].slice(0, FEATURED_COUNT);

const SOURCES = {
  en: { data: dataEn, experience: experienceEn, projects: projectsEn, tags: tagsEn, roles: rolesEn, techs: techsEn, providers: providersEn, contact: contactEn, method: methodEn },
  ja: { data: dataJa, experience: experienceJa, projects: projectsJa, tags: tagsJa, roles: rolesJa, techs: techsJa, providers: providersJa, contact: contactJa, method: methodJa },
};

function build(lang: Lang) {
  const layer = lang === "en" ? null : SOURCES[lang];
  const data = overlay(dataEn, layer?.data);
  const experience = overlay(experienceEn, layer?.experience);
  const rawProjects = overlay(projectsEn, layer?.projects);
  const names = {
    tags: overlay(tagsEn as Named, layer?.tags),
    roles: overlay(rolesEn as Named, layer?.roles),
    techs: overlay(techsEn as Named, layer?.techs),
    providers: overlay(providersEn as Named, layer?.providers),
  };
  const contact = overlay(contactEn, layer?.contact);
  const method = overlay(methodEn, layer?.method);

  const projects = rawProjects.map((p, i) => resolveProject(p, projectsEn[i], names)).sort(byDateDesc);
  const featured = pickFeatured(projects);

  const sites = uniqueSites(projectsEn);
  const since = data.user.since;
  const years = new Date().getFullYear() - data.user.professional;
  const kpiValue: Record<string, string> = { sites: String(sites), since: String(since), years: String(years) };

  // About's "projects shipped" stat is the same derived count as the hero's,
  // so the page never states two different numbers. Matched on the English
  // label: the Japanese one is a translation of it.
  const stats = data.about.stats.map((s, i) =>
    dataEn.about.stats[i]?.label === "Projects Shipped" ? { ...s, value: String(sites) } : s,
  );

  // Each filter box offers the values the projects actually use, in the
  // lookup tables' order, named in this language.
  const used = (f: Facet) => new Set(projects.flatMap((p) => p.ids[f]));
  const optionsOf = (f: Facet, table: Named) =>
    Object.entries(table).filter(([id]) => used(f).has(id)).map(([id, o]) => ({ id, name: o.name }));
  const facets: Record<Facet, { id: string; name: string }[]> = {
    tags: optionsOf("tags", names.tags),
    role: optionsOf("role", names.roles),
    provider: optionsOf("provider", names.providers),
  };

  return {
    lang,
    facets,
    data: { ...data, about: { ...data.about, stats } },
    experience,
    projects,
    featured,
    contact,
    method,
    kpis: data.hero.kpis.map((k) => ({ ...k, value: kpiValue[k.key] ?? "" })),
    chapters: data.ui.chapters,
  };
}

export type Content = ReturnType<typeof build>;

const cache = new Map<Lang, Content>();

/** Every piece of content for one language, resolved and ready to render. */
export function getContent(lang: Lang): Content {
  let c = cache.get(lang);
  if (!c) cache.set(lang, (c = build(lang)));
  return c;
}

/**
 * The other language's chapter names and catch line: each section heading is
 * set in the page's language with the other language behind it as a ghost.
 */
export function getMirror(lang: Lang) {
  const other = getContent(otherLang(lang));
  return { lang: other.lang, chapters: other.chapters, catch: other.data.hero.catch };
}
