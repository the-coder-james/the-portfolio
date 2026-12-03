// E2E-21: the Works index (WorksIndex.tsx, FilterSelect.tsx): search, the
// multi-select filter boxes, chips, empty state, the list/grid toggle, the
// rows that open in place, the phone's batches, and the page without script.
// E2E-38: the images. Expected counts come from the data.
// P2-QA-05 focus after a control removes itself, P2-QA-06 the page without
// script, P2-QA-10 a repository link is labelled as one.
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expect, test } from "./helpers/fixtures";
import { open, settle } from "./helpers/page";

interface Project { title: string; description: string; tags: string[]; role: number; provider: number; siteurl: string | null }
const read = <T,>(f: string): T => JSON.parse(readFileSync(new URL(`../../src/assets/${f}`, import.meta.url), "utf8"));
const projects = read<Project[]>("projectlist.json");
const taglist = read<Record<string, { name: string }>>("taglist.json");
const roles = read<Record<string, { name: string }>>("roles.json");
const TOTAL = projects.length;

const status = (page: Page) => page.locator("#works .works-status");
const rows = (page: Page) => page.locator("#works .works-row");
const search = (page: Page) => page.getByRole("searchbox", { name: "Search projects" });
const matching = (q: string) => projects.filter((p) => `${p.title}\n${p.description}`.toLowerCase().includes(q)).length;
const box = (page: Page, facet: "Platform" | "Role" | "Via") => page.locator("#works .filter-select").filter({ hasText: `${facet}:` });
const listbox = (page: Page) => page.getByRole("listbox");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** An option by its name; its accessible name continues ", <n> projects". */
const option = (page: Page, name: string) => listbox(page).getByRole("option", { name: new RegExp(`^${esc(name)}\\s*,`) });
const expectMatched = (page: Page, n: number, shown = n) => expect(status(page)).toHaveText(`Showing ${shown} of ${n}`);
const chip = (page: Page, name: string) => page.getByRole("button", { name: `${name}: remove filter` });
/** A project link's accessible name: its label, then the title for context (a visually hidden ": title"). */
const name = (label: string, title: string) => new RegExp(`^${esc(label)}\\s*: ${esc(title)}$`);
/** Open the index row whose link goes to `url`. */
const openRowOf = (page: Page, url: string) => rows(page).filter({ has: page.locator(`a[href="${url}"]`) }).locator("summary").click();
/** Projects whose link is a github.com repository, not a site. */
const repos = projects.filter((p) => p.siteurl && new URL(p.siteurl).hostname === "github.com");

/** The two platforms carried by the most projects, so a union is a real widening. */
const [tagA, tagB] = Object.keys(taglist)
  .map((id) => ({ id, n: projects.filter((p) => p.tags.includes(id)).length }))
  .sort((a, b) => b.n - a.n)
  .map((t) => t.id);

test.describe("E2E-21 the Works index, desktop", () => {
  test.skip(({ isMobile }) => isMobile, "desktop shows every row at once");

  test("search matches titles and descriptions, and the status counts the filtered set", async ({ page }) => {
    await open(page, "works");
    await expectMatched(page, TOTAL);
    await expect(rows(page)).toHaveCount(TOTAL);
    // A word that appears in descriptions, so title-only matching would undercount.
    const q = "corporate";
    const n = matching(q);
    expect(n).toBeGreaterThan(0);
    await search(page).fill(q);
    await expectMatched(page, n);
    await expect(rows(page)).toHaveCount(n);
    await page.getByRole("button", { name: "Clear search" }).click();
    await expectMatched(page, TOTAL);
    await expect(search(page)).toHaveValue("");
  });

  test("a box takes more than one value: OR within a box, AND across boxes", async ({ page }) => {
    await open(page, "works");
    await box(page, "Platform").click();
    await expect(listbox(page)).toBeVisible();
    await expect(listbox(page)).toHaveAttribute("aria-multiselectable", "true");

    await option(page, taglist[tagA].name).click();
    const byA = projects.filter((p) => p.tags.includes(tagA));
    await expectMatched(page, byA.length);
    // The list stays open, so a second value is one more click.
    await option(page, taglist[tagB].name).click();
    const byAorB = projects.filter((p) => p.tags.includes(tagA) || p.tags.includes(tagB));
    expect(byAorB.length, "the union widens the list").toBeGreaterThan(byA.length);
    await expectMatched(page, byAorB.length);
    await page.keyboard.press("Escape");
    await expect(listbox(page)).toBeHidden();
    // The closed box shows the first value and how many more.
    await expect(box(page, "Platform")).toContainText(taglist[tagA].name);
    await expect(box(page, "Platform")).toContainText("+1");
    await expect(page.getByRole("button", { name: /: remove filter$/ })).toHaveCount(2);

    // A second box narrows what the first widened.
    const roleId = Object.keys(roles).find((r) => byAorB.some((p) => String(p.role) === r) && byAorB.some((p) => String(p.role) !== r))!;
    await box(page, "Role").click();
    await option(page, roles[roleId].name).click();
    await page.keyboard.press("Escape");
    const both = byAorB.filter((p) => String(p.role) === roleId);
    expect(both.length).toBeLessThan(byAorB.length);
    await expectMatched(page, both.length);

    // One chip removes one value; "Clear filters" removes the rest.
    await page.getByRole("button", { name: `${taglist[tagB].name}: remove filter` }).click();
    await expectMatched(page, projects.filter((p) => p.tags.includes(tagA) && String(p.role) === roleId).length);
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expectMatched(page, TOTAL);
    await expect(page.getByRole("button", { name: /: remove filter$/ })).toHaveCount(0);
    await expect(box(page, "Platform")).toContainText("all");
  });

  test("each option counts what choosing it would show", async ({ page }) => {
    await open(page, "works");
    await box(page, "Platform").click();
    for (const [id, t] of Object.entries(taglist)) {
      const n = projects.filter((p) => p.tags.includes(id)).length;
      if (n === 0) continue; // a value no project uses is not offered
      await expect(option(page, t.name).locator(".filter-option-count")).toHaveText(String(n));
    }
  });

  test("the box works from the keyboard and hands focus back when it closes", async ({ page }) => {
    await open(page, "works");
    await box(page, "Platform").focus();
    await page.keyboard.press("Enter");
    await expect(listbox(page)).toBeFocused();
    const names = await listbox(page).getByRole("option").locator(".filter-option-name").allTextContents();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(option(page, names[1])).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await page.keyboard.press(" ");
    await expect(option(page, names[0])).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press(" ");
    await expect(option(page, names[0])).toHaveAttribute("aria-selected", "false");
    // Escape closes and returns to the box; so does Tab, rather than leaving
    // focus stranded in the portal at the end of <body>.
    await page.keyboard.press("Escape");
    await expect(listbox(page)).toBeHidden();
    await expect(box(page, "Platform")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(listbox(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(listbox(page)).toBeHidden();
    await expect(box(page, "Platform")).toBeFocused();
  });

  test("no match shows the empty state; the view toggle reports its state and switches layout", async ({ page }) => {
    await open(page, "works");
    await search(page).fill("zzzz-no-such-project");
    await expect(page.getByText("No projects match.")).toBeVisible();
    await expectMatched(page, 0);
    await search(page).fill("");
    const list = page.getByRole("button", { name: "List view" });
    const grid = page.getByRole("button", { name: "Grid view" });
    await expect(list).toHaveAttribute("aria-pressed", "true");
    await grid.click();
    await expect(grid).toHaveAttribute("aria-pressed", "true");
    await expect(list).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#works .works-card")).toHaveCount(TOTAL);
    await expect(rows(page)).toHaveCount(0);
  });

  test("the empty state clears the search and every filter in one step, and keeps focus (P2-QA design a)", async ({ page }) => {
    await open(page, "works");
    await box(page, "Platform").click();
    await option(page, taglist[tagA].name).click();
    await page.keyboard.press("Escape");
    await search(page).fill("zzzz-no-such-project");
    await expectMatched(page, 0);
    const reset = page.getByRole("button", { name: "Clear search and filters" });
    await reset.focus();
    await page.keyboard.press("Enter");
    await expectMatched(page, TOTAL);
    await expect(search(page)).toHaveValue("");
    await expect(page.getByRole("button", { name: /: remove filter$/ })).toHaveCount(0);
    await expect(search(page)).toBeFocused();
  });

  test("removing a chip, clearing the filters or the search never drops focus to the page (P2-QA-05)", async ({ page }) => {
    await open(page, "works");
    await box(page, "Platform").click();
    await option(page, taglist[tagA].name).click();
    await option(page, taglist[tagB].name).click();
    // Radix hands focus back to the box after Escape, asynchronously: wait
    // for it, or under load it lands after the focus() below and Enter
    // reopens the box instead of pressing the chip.
    await page.keyboard.press("Escape");
    await expect(box(page, "Platform")).toBeFocused();
    const roleId = Object.keys(roles).find((r) => projects.some((p) => String(p.role) === r && (p.tags.includes(tagA) || p.tags.includes(tagB))))!;
    await box(page, "Role").click();
    await option(page, roles[roleId].name).click();
    await page.keyboard.press("Escape");
    await expect(box(page, "Role")).toBeFocused();

    // A chip hands focus to the next chip...
    await chip(page, taglist[tagA].name).focus();
    await page.keyboard.press("Enter");
    await expect(chip(page, taglist[tagA].name)).toHaveCount(0);
    await expect(chip(page, taglist[tagB].name)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(chip(page, roles[roleId].name)).toBeFocused();
    // ...and the last one to the box its value came from.
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /: remove filter$/ })).toHaveCount(0);
    await expect(box(page, "Role")).toBeFocused();

    // "Clear filters" hands focus to the first box.
    await box(page, "Via").click();
    await listbox(page).getByRole("option").first().click();
    await page.keyboard.press("Escape");
    await expect(box(page, "Via")).toBeFocused();
    await page.getByRole("button", { name: "Clear filters" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /: remove filter$/ })).toHaveCount(0);
    await expect(box(page, "Platform")).toBeFocused();

    // The search's clear button hands it back to the search field.
    await search(page).fill("corporate");
    await page.getByRole("button", { name: "Clear search" }).focus();
    await page.keyboard.press("Enter");
    await expect(search(page)).toHaveValue("");
    await expect(search(page)).toBeFocused();
  });

  test("a repository link says so: View on GitHub, in the featured rows, the list and the grid (P2-QA-10)", async ({ page }) => {
    expect(repos.length, "the data has a github.com link to check").toBeGreaterThan(0);
    await open(page, "works");
    for (const p of repos) {
      for (const a of await page.locator(`#works .featured-text a[href="${p.siteurl}"]`).all()) {
        await expect(a).toHaveAccessibleName(name("View on GitHub", p.title));
      }
      // Featured or not, it is in the list, inside its row's closed details.
      await openRowOf(page, p.siteurl!);
      await expect(page.locator(`#works .works-row a[href="${p.siteurl}"]`)).toHaveAccessibleName(name("View on GitHub", p.title));
    }
    // Every other link is a site.
    const visits = await page.locator('#works a.text-link').evaluateAll((as) =>
      as.map((a) => ({ host: new URL((a as HTMLAnchorElement).href).hostname, text: (a.firstChild?.textContent ?? "").trim() })),
    );
    for (const v of visits) expect(v.text, v.host).toBe(v.host === "github.com" ? "View on GitHub" : "Visit site");
    await page.getByRole("button", { name: "Grid view" }).click();
    for (const p of repos) {
      await expect(page.locator(`#works .works-card a[href="${p.siteurl}"]`)).toHaveAccessibleName(name("View on GitHub", p.title));
    }
  });

  test("a row opens in place to its screenshot, description and link", async ({ page }) => {
    await open(page, "works");
    const first = rows(page).first();
    const detail = first.locator(".works-row-detail");
    await expect(detail).toBeHidden();
    await first.locator("summary").click();
    await expect(detail).toBeVisible();
    await expect(detail.locator("img")).toHaveAttribute("alt", /^Screenshot of /);
    await expect(detail.locator("p").filter({ hasText: projects.length ? /\S/ : /x/ }).first()).toBeVisible();
    // From the keyboard too: the summary is a button.
    await first.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(detail).toBeHidden();
  });
});

test.describe("E2E-21 the Works index, phone", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone grows the list a batch at a time");

  test("the list shows a batch of eight, and Show more brings the next with focus on it", async ({ page }) => {
    await open(page, "works");
    await expect(rows(page)).toHaveCount(8);
    await expectMatched(page, TOTAL, 8);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(rows(page)).toHaveCount(16);
    await expectMatched(page, TOTAL, 16);
    // Focus moved to the first new row, not to <body>.
    expect(await page.evaluate(() => [...document.querySelectorAll("#works .works-row")].indexOf(document.activeElement as Element))).toBe(8);
    // A new search starts the batches again.
    await search(page).fill("a");
    await expect(rows(page)).toHaveCount(Math.min(8, matching("a")));
  });
});

test.describe("E2E-21 the Works index in Japanese", () => {
  test.skip(({ isMobile }) => isMobile, "the strings do not depend on the viewport");

  test("boxes, options, chips and status speak Japanese", async ({ page }) => {
    await open(page, "works", "ja");
    await expect(page.locator("#works .works-status")).toHaveText(`${TOTAL}件中${TOTAL}件を表示`);
    for (const p of repos) {
      await openRowOf(page, p.siteurl!);
      await expect(page.locator(`#works .works-row a[href="${p.siteurl}"]`)).toHaveAccessibleName(name("GitHubで見る", p.title));
    }
    const platform = page.locator("#works .filter-select").filter({ hasText: "プラットフォーム:" });
    await expect(platform).toContainText("すべて");
    await platform.click();
    await expect(listbox(page)).toHaveAccessibleName("絞り込み プラットフォーム");
    await listbox(page).getByRole("option").first().click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: /の絞り込みを外す$/ })).toHaveCount(1);
    await page.locator("#works-search").fill("zzzz");
    await expect(page.getByText("該当する実績はありません。")).toBeVisible();
    await expect(page.getByRole("button", { name: "検索と絞り込みを解除" })).toBeVisible();
  });
});

test.describe("E2E-21 without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("every project is listed, each row still opens, and the controls that need script are not shown (P2-QA-06)", async ({ page }) => {
    await page.goto("#works");
    await expect(rows(page)).toHaveCount(TOTAL);
    for (const r of await rows(page).all()) await expect(r).toBeVisible();
    await expect(page.locator("#works .works-tools")).toBeHidden();
    await expect(page.locator("#works .works-status")).toBeHidden();
    await expect(page.locator("#works .works-more")).toBeHidden();
    const first = rows(page).first();
    await first.locator("summary").click();
    await expect(first.locator(".works-row-detail")).toBeVisible();
  });
});

test.describe("E2E-38 images", () => {
  test("no image is in the first view; every one waits, and is described and sized", async ({ page }) => {
    await open(page, "home");
    // The hero's frame is a drawn storyboard (inline SVG), not a screenshot.
    expect(await page.locator("#home img").count()).toBe(0);
    const imgs = await page.locator("main img").evaluateAll((els) =>
      els.map((e) => ({
        alt: e.getAttribute("alt"),
        w: e.getAttribute("width"),
        h: e.getAttribute("height"),
        loading: e.getAttribute("loading"),
        avif: !!e.closest("picture")?.querySelector('source[type="image/avif"]'),
        src: e.getAttribute("src"),
      })),
    );
    // Eight featured, the Method sheet, and the index (a batch of eight on a phone).
    expect(imgs.length).toBeGreaterThanOrEqual(8 + 1 + 8);
    for (const i of imgs) {
      expect(i.alt, i.src ?? "").toMatch(/\S/);
      expect(Number(i.w), "width").toBeGreaterThan(0);
      expect(Number(i.h), "height").toBeGreaterThan(0);
      expect(i.avif, `${i.src} offers AVIF`).toBe(true);
      expect(i.src, "served from the build, under the base path").toMatch(/^\/the-portfolio\/_astro\/.+\.webp$/);
    }
    expect(imgs.filter((i) => i.loading !== "lazy")).toEqual([]);
    await settle(page);
  });
});
