// ST-08: the Japanese overlays in src/assets/ja/ can only translate, never
// restructure (src/lib/content.ts merges them over the English files).
//  - every overlay parses, and every key path in it exists in its base;
//  - arrays of objects keep the base's length (they merge by index);
//  - the translation metadata says what state the draft is in.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ASSETS = path.resolve(import.meta.dirname, "../../src/assets");
const read = (f: string) => JSON.parse(readFileSync(path.join(ASSETS, f), "utf8"));
const overlays = readdirSync(path.join(ASSETS, "ja")).filter((f) => f.endsWith(".json") && !f.startsWith("_"));

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Paths in `layer` that its base does not have, or arrays whose shape differs. */
function strays(base: unknown, layer: unknown, at = ""): string[] {
  if (Array.isArray(layer)) {
    if (!Array.isArray(base)) return [`${at} is an array, the base is not`];
    if (!base.every(isObj)) return []; // arrays of strings replace the base whole
    const out = layer.length === base.length ? [] : [`${at} has ${layer.length} items, the base ${base.length}`];
    return out.concat(layer.flatMap((item, i) => strays(base[i], item, `${at}[${i}]`)));
  }
  if (isObj(layer)) {
    if (!isObj(base)) return [`${at} is an object, the base is not`];
    return Object.entries(layer).flatMap(([k, v]) => (k in base ? strays(base[k], v, at ? `${at}.${k}` : k) : [`${at ? `${at}.` : ""}${k} is not in the base`]));
  }
  if (typeof layer !== typeof base) return [`${at} is a ${typeof layer}, the base a ${typeof base}`];
  return [];
}

describe("ST-08 Japanese overlays", () => {
  it("covers every translatable file", () => {
    expect(overlays.sort()).toEqual(
      ["contact.json", "data.json", "experience.json", "method.json", "projectlist.json", "projectprovider.json", "roles.json", "taglist.json", "techs.json"],
    );
  });

  for (const file of overlays) {
    it(`${file} only translates what ${file} in English already has`, () => {
      expect(strays(read(file), read(`ja/${file}`))).toEqual([]);
    });
  }

  it("never carries URLs, image paths or ids: those live once, in English", () => {
    const text = overlays.map((f) => readFileSync(path.join(ASSETS, "ja", f), "utf8")).join("\n");
    expect(text.match(/"(siteurl|url|href|image|hash|id|ogImage|googleSiteVerification)"\s*:/g) ?? []).toEqual([]);
  });

  it("the translation metadata records the draft's state", () => {
    const meta = read("ja/_meta.json");
    expect(meta).toMatchObject({ locale: "ja-JP", sourceLocale: "en" });
    expect(["draft", "proofread"]).toContain(meta.status);
    expect(typeof meta.proofread).toBe("boolean");
    expect(Array.isArray(meta.reviewNotes)).toBe(true);
  });
});
