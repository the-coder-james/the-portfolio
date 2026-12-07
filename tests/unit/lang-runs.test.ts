// UT-LR: langRuns (src/lib/i18n.ts), which marks the Japanese in English copy
// (P6-QA-05, WCAG 3.1.2). The runs are rendered as text, so they must join
// back into exactly the input.
import { describe, expect, it } from "vitest";
import { langRuns } from "@/lib/i18n";
import projects from "@/assets/projectlist.json";

const ja = (runs: ReturnType<typeof langRuns>) => runs.filter((r) => r.lang === "ja").map((r) => r.text);

describe("UT-LR langRuns", () => {
  it("marks a client's Japanese name inside English copy", () => {
    expect(langRuns("The corporate homepage of 永峰大吾建築設計事務所 (Nagamine Daigo Architects).", "en")).toEqual([
      { text: "The corporate homepage of " },
      { text: "永峰大吾建築設計事務所", lang: "ja" },
      { text: " (Nagamine Daigo Architects)." },
    ]);
  });

  it("keeps a list of Japanese words, and words a space apart, as one run", () => {
    expect(ja(langRuns("Rentals of 振袖, 卒業袴, 留袖 for 成人式.", "en"))).toEqual(["振袖, 卒業袴, 留袖", "成人式"]);
    expect(ja(langRuns("for 横浜たにや ぎょらん工房 (Yokohama)", "en"))).toEqual(["横浜たにや ぎょらん工房"]);
  });

  it("takes the long-vowel mark, the middle dot and full-width brackets with the word", () => {
    expect(ja(langRuns("Nomad（ノマド）, a brand", "en"))).toEqual(["（ノマド）"]);
    expect(ja(langRuns("西船南口整体院・西船橋カイロプラクティック (Nishifuna)", "en"))).toEqual(["西船南口整体院・西船橋カイロプラクティック"]);
  });

  it("leaves Latin, typographic punctuation and lone full-width marks alone", () => {
    expect(langRuns("Japanese–language “quoted” ‑ text （A）", "en")).toEqual([{ text: "Japanese–language “quoted” ‑ text （A）" }]);
    expect(langRuns("", "en")).toEqual([]);
  });

  it("leaves the middle dot between numbers alone (Script_Extensions counts it as Han)", () => {
    expect(langRuns("1440 · 768 · 390", "en")).toEqual([{ text: "1440 · 768 · 390" }]);
  });

  it("starts and ends with a Japanese run without empty pieces", () => {
    expect(langRuns("うなぎ eel 蒲焼き", "en")).toEqual([
      { text: "うなぎ", lang: "ja" },
      { text: " eel " },
      { text: "蒲焼き", lang: "ja" },
    ]);
  });

  it("marks nothing on the Japanese page", () => {
    expect(langRuns("株式会社サクシスのWebサイト", "ja")).toEqual([{ text: "株式会社サクシスのWebサイト" }]);
  });

  it("returns every description whole, and marks every one holding Japanese", () => {
    const jp = /[\p{sc=Hira}\p{sc=Kana}\p{sc=Han}]/u;
    for (const p of projects as { description: string }[]) {
      const runs = langRuns(p.description, "en");
      expect(runs.map((r) => r.text).join("")).toBe(p.description);
      for (const r of runs) if (!r.lang) expect(jp.test(r.text), r.text).toBe(false);
    }
  });
});
