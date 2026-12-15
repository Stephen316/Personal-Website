// Builds smaller copies of the shore images in public/shore, for srcset, and
// src/lib/shore-images.json listing each image's size and its copies' widths.
// Run after changing an image there: node scripts/build-shore-variants.cjs
//
// Copies step down by 1.25x from the original, which stays the largest
// candidate, until they're narrower than MIN. A copy is name-<width>.webp.
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const dir = path.join(root, "public/shore");
const STEP = 1.25;
const MIN = 280;

// Trace the furthest solid pixel in each column, including every partly
// submerged stone. Shadows are transparent to the fish. The web app gets
// just the outline, so it never needs to read pixels back from WebGL.
async function buildKoiBank() {
  const { WEB_SHORE, placePiece, shoreAt, shoreBase } = await import("../src/lib/shoreline.ts");
  const width = 1440;
  const base = shoreBase(width, 900);
  const edge = Array.from({ length: width }, (_, x) => shoreAt(x, width, 900) - base);
  async function trace(src, left, top, w, h, tiles = 1) {
    const { data, info } = await sharp(path.join(root, "public", src))
      .extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
    const rows = info.height / tiles;
    for (let x = 0; x < info.width; x++) {
      const col = Math.floor(left + (x + 0.5) * w / info.width);
      if (col < 0 || col >= width) continue;
      for (let y = rows - 1; y >= 0; y--) {
        if (!data[y * info.width + x]) continue;
        edge[col] = Math.max(edge[col], top + (y + 1) * h / rows);
        break;
      }
    }
  }
  for (const piece of WEB_SHORE) {
    const box = placePiece(piece, width, 900);
    await trace(piece.src, box.left, box.top - base, box.width, box.height);
  }
  // Same registration as uShallows in pond.ts. Day and night share alpha.
  await trace("/garden/shallows.webp", 0, -80, width, 256, 3);

  // Both ends of every interval cover all the stones inside it. Limit
  // the slope to 1:2 so a fin can't straddle a spike between samples.
  // Allow for the wet layer's ±3.4 px refraction on both axes and filtering.
  const step = 8;
  const bank = [];
  for (let x = 0; x <= width; x += step) {
    let high = -Infinity;
    for (let i = 0; i < width; i++) {
      high = Math.max(high, edge[i] - 0.5 * Math.max(0, Math.abs(x - i - 0.5) - step));
    }
    bank.push(Math.ceil(high + 8));
  }
  fs.writeFileSync(path.join(root, "src/lib/koi-bank.json"), JSON.stringify(bank) + "\n");
}

(async () => {
  await buildKoiBank();
  for (const f of fs.readdirSync(dir)) if (/-\d+\.webp$/.test(f)) fs.unlinkSync(path.join(dir, f));
  const manifest = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort()) {
    const file = path.join(dir, f);
    const { width, height } = await sharp(file).metadata();
    const widths = [];
    for (let w = Math.round(width / STEP); w >= MIN; w = Math.round(w / STEP)) {
      await sharp(file)
        .resize({ width: w })
        .webp({ quality: 82, alphaQuality: 100, effort: 4, smartSubsample: true })
        .toFile(path.join(dir, f.replace(/\.webp$/, `-${w}.webp`)));
      widths.push(w);
    }
    manifest[`/shore/${f}`] = { width, height, widths };
    console.log(`${f} ${width}x${height} -> ${widths.join(", ")}`);
  }
  fs.writeFileSync(path.join(root, "src/lib/shore-images.json"), JSON.stringify(manifest, null, 1) + "\n");
})();
