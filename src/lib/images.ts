/**
 * The project screenshots, as Astro image metadata.
 *
 * Sources live in src/images/projects/ (build inputs, never deployed as-is:
 * they are ~3300px wide). Astro's image pipeline (astro:assets, sharp) writes
 * AVIF and WebP at the widths each layout asks for into _astro/ at build time,
 * so nothing derived is committed. The data names an image by its old public
 * path ("projects/moe.jpg"); `projectImage()` resolves that to the source.
 *
 * Never read a property of the metadata directly (meta.width, meta.src...):
 * Astro wraps it in a proxy that marks the original as used on any read, and a
 * used original is copied into the build -- 41 sources, ~31 MB. Read from
 * `size()` (a plain clone) instead, and hand the metadata itself only to
 * astro:assets (<Picture>, getImage).
 */
import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

// Every file this glob matches is bundled, and Astro copies an image that is
// never transformed straight into the build. So src/images/projects/ holds only
// images projectlist.json uses (tests/static/images.test.ts checks); a
// screenshot for a project not yet listed waits in src/images/unlisted/.
const files = import.meta.glob<ImageMetadata>("/src/images/projects/*.{jpg,jpeg,png,webp}", {
  import: "default",
});

const byName = new Map(Object.entries(files).map(([path, load]) => [path.split("/").pop()!, load]));

/** The source image for a data path such as "projects/moe.jpg". Throws if missing: a typo should fail the build. */
export async function projectImage(url: string): Promise<ImageMetadata> {
  const load = byName.get(url.split("/").pop()!);
  if (!load) throw new Error(`No image for "${url}" in src/images/projects/`);
  return load();
}

/** Encoding quality for every derivative (sharp's scale): screenshots hold up well at this. */
export const QUALITY = 55;

/** Width and height without touching the tracking proxy (see above). */
export function size(meta: ImageMetadata): { width: number; height: number } {
  const plain = (meta as ImageMetadata & { clone?: ImageMetadata }).clone ?? meta;
  return { width: plain.width, height: plain.height };
}

/** What an island needs to print a responsive <picture> without astro:assets. */
export interface ImageSet {
  avif: string;
  webp: string;
  src: string;
  width: number;
  height: number;
}

/**
 * The width of the plain `src` beside a srcset: the middle one of `widths`.
 *
 * getImage() and <Picture> also render a `src` for every format, at `width`,
 * or at the source's full size (~3300px, ~600 KB) when there is none -- and
 * write it whether or not the page uses it (an AVIF <source> never does). So
 * every call passes a `width` that is one of its `widths`: the src is then the
 * same file as that srcset entry, and nothing extra ships (P2-QA-08,
 * tests/dist).
 */
const fallbackWidth = (widths: number[]) => widths[Math.floor(widths.length / 2)];

/**
 * The widths a source can supply (never upscaled), and the src's width among
 * them: the `widths` and `width` props for <Picture>, spread in.
 */
export function pictureWidths(meta: ImageMetadata, widths: number[]): { widths: number[]; width: number } {
  const { width } = size(meta);
  const fit = widths.filter((w) => w <= width);
  const use = fit.length ? fit : [width];
  return { widths: use, width: fallbackWidth(use) };
}

/** AVIF and WebP srcsets at the given widths, for an island's <picture>. */
export async function imageSet(url: string, widths: number[]): Promise<ImageSet> {
  const meta = await projectImage(url);
  const { width, height } = size(meta);
  const { widths: use, width: src } = pictureWidths(meta, widths);
  const [avif, webp] = await Promise.all([
    getImage({ src: meta, width: src, widths: use, format: "avif", quality: QUALITY }),
    getImage({ src: meta, width: src, widths: use, format: "webp", quality: QUALITY }),
  ]);
  return {
    avif: avif.srcSet.attribute,
    webp: webp.srcSet.attribute,
    src: webp.src,
    width,
    height,
  };
}
