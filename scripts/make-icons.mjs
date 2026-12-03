// Rasterises public/favicon.svg (the mark: the signature's J) into the PNG
// icons that platforms without SVG icon support ask for: the iOS home screen
// (apple-touch-icon, 180px, no transparency) and a 32px fallback.
//
//   npm run icons    (after changing public/favicon.svg)
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const svg = await readFile(new URL("../public/favicon.svg", import.meta.url));
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname;

// iOS rounds the corners itself and shows transparency as black: the tile is
// drawn square, edge to edge, on its own sumi.
const square = Buffer.from(svg.toString().replace(/rx="[^"]*"/, 'rx="0"'));
await sharp(square, { density: 900 }).resize(180, 180).png().toFile(out("apple-touch-icon.png"));
await sharp(svg, { density: 300 }).resize(32, 32).png().toFile(out("favicon-32.png"));
console.log("wrote public/apple-touch-icon.png, public/favicon-32.png");
