// Run with Node 24 to bake the no-JavaScript version of the About outlines.
import sharp from "sharp";
import { boulderRadius, rakePitch, renderStoneRake } from "../src/lib/sand.ts";

const pitch = rakePitch(1440);
const boulder = boulderRadius(1440, 900);

async function render(file, kind, width, height, stoneWidth, aspect) {
  const stone = { x: width / 2, y: height / 2, r: stoneWidth / 2.08, aspect };
  const bytes = 4 * width * height;
  const pixels = new Uint8ClampedArray(2 * bytes);
  for (const [row, night] of [false, true].entries()) {
    const data = pixels.subarray(row * bytes, (row + 1) * bytes);
    renderStoneRake({ width, height, data }, kind, stone, pitch, boulder, night);
  }
  await sharp(pixels, { raw: { width, height: 2 * height, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile(file);
}

await render("public/stones/stone-2-rake.webp", "rock", 432, 352, 200, 303 / 520);
await render("public/garden/pebble-rake.webp", "pebble", 324, 324, 72, 291 / 280);
