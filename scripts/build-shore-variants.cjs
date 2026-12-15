// Build the sand-side mask, koi boundary and responsive shoreline from
// the packed garden masters. Run node scripts/build-shore-variants.cjs.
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

// Fade the moss, gravel and cast shadows into the sand together. Use the
// actual stone silhouettes to keep the pebbles at the edge fully visible.
async function buildBankMask() {
  const { BANK_MASK, SOURCE_SHORE, STONE_BANK, bankOutline, placePiece } = await import("../src/lib/shoreline.ts");
  const box = placePiece(STONE_BANK, SOURCE_SHORE);
  const edge = bankOutline(SOURCE_SHORE);
  const { data: stones, info } = await sharp(path.join(root, "public", STONE_BANK.src))
    .extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const scale = width / box.width;
  const mask = Buffer.alloc(stones.length * 2); // black with an alpha channel
  const clamp = t => Math.max(0, Math.min(1, t));
  for (let x = 0, segment = 1; x < width; x++) {
    const u = box.left + (x + 0.5) / scale;
    while (edge[segment][0] < u) segment++;
    const [x0, y0] = edge[segment - 1], [x1, y1] = edge[segment];
    const top = y0 + (y1 - y0) * (u - x0) / (x1 - x0) - box.top;
    for (let y = 0; y < height; y++) {
      const i = y * width + x;
      const depth = (y + 0.5) / scale - top;
      if (depth < 0) {
        stones[i] = 0;
        continue;
      }
      if (depth >= 9) {
        mask[2 * i + 1] = 255;
        continue;
      }
      // Break up the fade with small clumps and repeatable fine shoots.
      const clumps = 0.8 * Math.sin(x * 0.45) + 0.55 * Math.cos(x * 0.66 + y * 0.18);
      const grain = (Math.imul(i ^ (i >>> 8), 0x9e3779b1) >>> 0) / 2 ** 32;
      const t = clamp((depth + clumps + 2.3 * (grain - 1)) / 4.5);
      mask[2 * i + 1] = Math.round(255 * t * t * (3 - 2 * t));
    }
  }
  // Keep the moss and contact shadows immediately around each whole stone.
  const cushion = await sharp(stones, { raw: { width, height, channels: 1 } })
    .blur(1.9 * scale).greyscale().raw().toBuffer();
  for (let i = 0; i < stones.length; i++) {
    const a = 2 * i + 1;
    mask[a] = Math.max(mask[a], stones[i], Math.round(255 * clamp((cushion[i] - 12) / 100)));
  }
  await sharp(mask, { raw: { width, height, channels: 2 } })
    .resize(box.width, box.height).webp({ lossless: true }).toFile(path.join(root, "public", BANK_MASK));
}

// Trace the furthest solid pixel in each column, including every partly
// submerged stone. Shadows are transparent to the fish. The web app gets
// just the outline, so it never needs to read pixels back from WebGL.
async function buildKoiBank() {
  const { BANK_LAYERS, SOURCE_SHORE, placePiece, shoreAt } = await import("../src/lib/shoreline.ts");
  const { width, base } = SOURCE_SHORE;
  const edge = Array.from({ length: width }, (_, x) => shoreAt(x, SOURCE_SHORE) - base);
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
  for (const piece of BANK_LAYERS) {
    const box = placePiece(piece, SOURCE_SHORE);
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

// Composite the exposed pebbles, moss and gravel from the lossless masters.
// Only the centre of the bank reaches the screen. Bake the sand fade into
// that crop and keep the cast shadows separate so the rake ignores them.
async function buildWebBank() {
  const { BANK_LAYERS, BANK_MASK, SOURCE_SHORE, STONE_BANK, WEB_BANK, placePiece } = await import("../src/lib/shoreline.ts");
  const garden = path.join(root, "design/garden");
  const { layers, shoreStrip } = JSON.parse(fs.readFileSync(path.join(garden, "manifest.json")));
  const box = placePiece(WEB_BANK, SOURCE_SHORE);
  const strip = placePiece(STONE_BANK, SOURCE_SHORE);
  const results = new Map();
  for (const mode of ["day", "night", "shadow"]) {
    const pass = mode === "day" && process.argv.includes("--study") ? "grey" : mode;
    const density = mode === "shadow" ? 1.5 : 3;
    const width = Math.round(box.width * density), height = Math.round(box.height * density);
    const overlays = [];
    for (const piece of BANK_LAYERS) {
      const layer = piece === STONE_BANK ? shoreStrip : layers[path.parse(piece.src).name];
      const [x, y, w, h] = mode === "shadow" && layer.shadowBox ? layer.shadowBox : [...layer.center, ...layer.size];
      const left = Math.round((x - w / 2 - box.left) * density);
      const top = Math.round((y - h / 2 - box.top) * density);
      const sw = Math.round(w * density), sh = Math.round(h * density);
      const x0 = Math.max(left, 0), y0 = Math.max(top, 0);
      const view = { left: x0 - left, top: y0 - top, width: Math.min(width, left + sw) - x0, height: Math.min(height, top + sh) - y0 };
      if (view.width <= 0 || view.height <= 0) continue;
      const input = await sharp(path.join(garden, layer[pass].png))
        .resize(sw, sh, { fit: "fill" }).extract(view).png().toBuffer();
      overlays.push({ input, left: x0, top: y0 });
    }
    const mask = await sharp(path.join(root, "public", BANK_MASK))
      .extract({ left: Math.round(box.left - strip.left), top: Math.round(box.top - strip.top), width: box.width, height: box.height })
      .resize(width, height).png().toBuffer();
    overlays.push({ input: mask, blend: "dest-in" });
    const name = path.parse(WEB_BANK.src).name + (mode === "day" ? "" : "-" + mode) + ".webp";
    const full = await sharp({ create: { width, height, channels: 4, background: "transparent" } })
      .composite(overlays).png().toBuffer();
    await sharp(full).webp({ quality: 90, smartSubsample: true, effort: 5 }).toFile(path.join(dir, name));
    results.set(name, full);
  }
  return results;
}

(async () => {
  await buildBankMask();
  await buildKoiBank();
  const bank = await buildWebBank();
  for (const f of fs.readdirSync(dir)) if (/-\d+\.webp$/.test(f)) fs.unlinkSync(path.join(dir, f));
  const manifest = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".webp")).sort()) {
    // The full stone strip is now an input to the crop, never a srcset.
    if (/^suhama(?:-night|-shadow)?\.webp$/.test(f)) continue;
    const file = path.join(dir, f);
    const { width, height } = await sharp(file).metadata();
    const widths = [];
    for (let w = Math.round(width / STEP); w >= MIN; w = Math.round(w / STEP)) {
      await sharp(bank.get(f) || file)
        .resize({ width: w })
        .webp({ quality: bank.has(f) ? 88 : 82, alphaQuality: 100, effort: 4, smartSubsample: true })
        .toFile(path.join(dir, f.replace(/\.webp$/, `-${w}.webp`)));
      widths.push(w);
    }
    manifest[`/shore/${f}`] = { width, height, widths };
    console.log(`${f} ${width}x${height} -> ${widths.join(", ")}`);
  }
  fs.writeFileSync(path.join(root, "src/lib/shore-images.json"), JSON.stringify(manifest, null, 1) + "\n");
})();
