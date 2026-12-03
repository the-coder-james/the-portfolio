// ST-09: the project screenshots. src/images/projects/ is globbed by
// src/lib/images.ts, and Astro copies any matched image that is never
// transformed straight into the build (a ~1 MB original). So the folder holds
// exactly the images projectlist.json uses, and every one it names exists.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const projects: { image: { url: string } }[] = JSON.parse(readFileSync(path.join(ROOT, "src/assets/projectlist.json"), "utf8"));
const used = new Set(projects.map((p) => path.basename(p.image.url)));
const present = new Set(readdirSync(path.join(ROOT, "src/images/projects")).filter((f) => !f.startsWith(".")));

describe("ST-09 project images", () => {
  it("every image the data names is in src/images/projects/", () => {
    expect([...used].filter((f) => !present.has(f))).toEqual([]);
  });

  it("src/images/projects/ holds nothing the data does not use (unlisted ones go to src/images/unlisted/)", () => {
    expect([...present].filter((f) => !used.has(f))).toEqual([]);
  });
});
