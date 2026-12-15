// Run with Node 24 to bake a single pass of the garden rake for /about.
import sharp from "sharp";
import { Rake } from "../src/lib/rake.ts";
import { createSandLamp, PITCH, Sand } from "../src/lib/sand.ts";

// Draw at twice the size of the 200px stone. The centre tine follows its
// sloping shoulders and flatter base, leaving room for three teeth inside.
const width = 864, height = 704;
const centre = { x: width / 2, y: height / 2 };
const stone = { ...centre, r: 400 / 2.08, aspect: 303 / 520 };
const sand = new Sand(width, height, { w: 1, h: 1, data: [224, 215, 196, 255] }, 2 * PITCH);
const rake = new Rake(sand, 7, 2 * PITCH);
for (let i = 0; i <= 360; i++) {
  const a = i * Math.PI / 180;
  const x = centre.x + 316 * Math.cos(a) - 9 * Math.sin(a);
  const y = centre.y + 228 * Math.sin(a) + 17 * (1 + Math.cos(2 * a)) - 9 * Math.cos(a);
  rake.move(x, y, i * 18);
}
rake.end();

// In hard-light at half opacity, mid-grey leaves the quartz untouched.
// Scale shadows towards black and highlights towards white from that point.
const sky = createSandLamp({ x: -width, y: 0, height: 100 }, [stone], null);
const frame = { x: 0, y: 0, w: width, h: height };
const pixels = new Uint8ClampedArray(width * height * 2);
const data = new Uint8ClampedArray(width * height * 4);
for (const [row, lamp] of [undefined, sky].entries()) {
  sand.shade({ data }, frame, lamp);
  for (let i = 0; i < width * height; i++) {
    const change = data[i * 4] - data[0];
    const range = change < 0 ? data[0] : 255 - data[0];
    pixels[row * width * height + i] = 128 + 255 * change / range;
  }
}
await sharp(pixels, { raw: { width, height: 2 * height, channels: 1 } })
  .resize(540).webp({ quality: 82, effort: 6 }).toFile("public/stones/stone-2-rake.webp");
