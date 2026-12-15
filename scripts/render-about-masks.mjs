// Bake the daylight canopy fade. The moving sand itself uses CSS gradients
// so the first upward gesture never waits for a mask image.
import sharp from "sharp";

function ramp(t, from, to) {
  return Math.max(0, Math.min(1, (t - from) / (to - from)));
}

async function mask(file, width, height, opacity) {
  const data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data[4 * (y * width + x) + 3] = Math.round(255 * opacity((x + .5) / width, (y + .5) / height));
    }
  }
  await sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile(`public/garden/${file}.webp`);
}

await mask("canopy-fade", 1, 256, (_, y) => 1 - ramp(y, .19, .55));
