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

(async () => {
  for (const f of fs.readdirSync(dir)) if (/-\d+\.webp$/.test(f)) fs.unlinkSync(path.join(dir, f));
  const manifest = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort()) {
    const file = path.join(dir, f);
    const { width, height } = await sharp(file).metadata();
    const widths = [];
    for (let w = Math.round(width / STEP); w >= MIN; w = Math.round(w / STEP)) {
      await sharp(file)
        .resize({ width: w })
        .webp({ quality: 82, alphaQuality: 100, effort: 6, smartSubsample: true })
        .toFile(path.join(dir, f.replace(/\.webp$/, `-${w}.webp`)));
      widths.push(w);
    }
    manifest[`/shore/${f}`] = { width, height, widths };
    console.log(`${f} ${width}x${height} -> ${widths.join(", ")}`);
  }
  fs.writeFileSync(path.join(root, "src/lib/shore-images.json"), JSON.stringify(manifest, null, 1) + "\n");
})();
