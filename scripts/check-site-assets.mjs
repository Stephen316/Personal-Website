// Run with Node 24 after npm run build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { WEB_BANK } from "../src/lib/shoreline.ts";

const home = readFileSync("out/index.html", "utf8");
const styles = [...home.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)]
  .map(([, href]) => readFileSync("out" + href, "utf8")).join("");

test("the name and up arrow link to About and the down arrow still links to Projects without JavaScript", () => {
  const about = home.split('id="about"')[1];
  assert.ok(about);
  const heading = (html) => html.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1];
  const signature = heading(home);
  assert.ok(signature);
  assert.match(signature, /<a\b[^>]*href="\/#about"/);
  assert.equal(about.match(/<h2\b[^>]*>(.*?)<\/h2>/s)?.[1], signature.replace(/<\/?a\b[^>]*>/g, ""));
  assert.doesNotMatch(signature, /<svg/);
  const cues = [...home.matchAll(/<a\b[^>]*class="[^"]*\bscroll-cue\b[^"]*"[^>]*>.*?<\/a>/gs)].map(([a]) => a);
  const up = cues.find(a => a.includes('href="/#about"'));
  assert.ok(up);
  assert.match(up, /class="arrow up".*<\/svg>\s*<span>About me<\/span>/s);
  const down = cues.find(a => a.includes('href="#projects"'));
  assert.ok(down);
  assert.match(down, /<span>Projects<\/span>\s*<svg[^>]*class="arrow down"/);
  assert.match(about, /<a\b[^>]*href="#garden"/);
  assert.match(about, /<a\b[^>]*href="#projects"/);
});

test("the About shadows extend both canopies without changing any garden pixels", async () => {
  const raw = (file) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const base of ["canopy", "canopy-portrait"]) {
    const master = "design/garden/masters/" + base;
    const original = await raw(master + ".png");
    const extended = await raw(master + "-extended.png");
    const north = await raw("out/garden/" + base + "-north.webp");
    const { width, height } = original.info;
    assert.deepEqual([north.info.width, north.info.height], [width, height / 2], base);
    assert.deepEqual([extended.info.width, extended.info.height], [width, height + north.info.height], base);
    assert.ok(extended.data.subarray(north.data.length).equals(original.data), base + " original");
    // Only the added rows go through WebP compression. Allow a mean
    // absolute difference of one intensity level per colour channel.
    const error = north.data.reduce((sum, value, i) => sum + Math.abs(value - extended.data[i]), 0);
    assert.ok(error < width * north.info.height * 3, base + " extension");
  }
});

test("the mobile cherry crosses the top corner and keeps one silhouette in both lights", async () => {
  const alpha = file => sharp(file).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  const day = await alpha("out/garden/cherry-mobile.webp");
  const night = await alpha("out/garden/cherry-mobile-night.webp");
  const { width, height } = day.info;
  assert.equal(width * 29, height * 25);
  assert.deepEqual([night.info.width, night.info.height], [width, height]);
  assert.ok(day.data.equals(night.data));
  // Both offsets in the mobile layout are relative to the branch width.
  const top = Math.round(.17 * width);
  const right = Math.round(.88 * width);
  const edge = day.data.subarray(top * width, top * width + right);
  assert.ok(edge.subarray(-10).some(a => a > 127), "missing wood at top-right");
  const visible = (a, i) => a > 127 && i % width < right;
  const bottom = Math.floor(day.data.findLastIndex(visible) / width);
  assert.ok(bottom < height - 1 && bottom - top > width * .9);
  const shadow = await alpha("out/garden/cherry-mobile-shadow.webp");
  assert.ok(shadow.data.some(Boolean));
  assert.ok(shadow.data.equals((await alpha("design/garden/masters/cherry-mobile-shadow.png")).data));
});

test("the opening garden preloads sand and selects the full shoreline after measuring it", () => {
  assert.match(home, /<link[^>]+rel="preload"[^>]+href="\/sand\.webp"/);
  const bank = home.match(/<img [^>]*data-src="\/shore\/[^>]+>/g);
  assert.equal(bank?.length, 3);
  for (const suffix of ["", "-night", "-shadow"]) {
    const src = WEB_BANK.src.replace(".webp", suffix + ".webp");
    assert.ok(bank.some(tag => tag.includes(`data-src="${src}"`)), src);
  }
  for (const tag of bank) assert.doesNotMatch(tag, /\ssrc(?:set)?=/i);
  assert.doesNotMatch(home, /<link[^>]+href="\/(shore|koi|previews)\//);
});

test("the first upward scroll keeps the garden covered before and during the About pan", () => {
  assert.match(styles, /html:has\([^)]*\.garden-viewport[^)]*\)\s*\{[^}]*overscroll-behavior(?:-y)?:\s*none/);
  // An external mask hides the whole sand bed until its request finishes,
  // even when a gradient is also present in the mask.
  const pan = styles.match(/\.garden-pan \.about-sand\s*\{[^}]*\}/g);
  assert.ok(pan?.length);
  for (const rule of pan) assert.doesNotMatch(rule, /mask(?:-image)?:[^;}]*url\(/);
});

test("the loading preview includes the garden, shoreline and pond in both lights at every layout", async () => {
  for (const asset of ["/garden/pond-still.webp", "/shore/bank-943.webp", "/shore/bank-night-943.webp"]) {
    assert.ok(styles.includes(asset), asset + " must be available from the initial CSS");
    assert.ok(statSync("out" + asset).size > 0);
  }
  // The pond's drawing buffer can be smaller than the CSS viewport. Avoid
  // enlarging a capture just to reach the sand layer's resolution.
  for (const [layout, sandWidth, pondWidth] of [
    ["", 1120, 960], ["-narrow", 390, 390], ["-compact", 600, 450],
    ["-portrait", 820, 615], ["-wide", 1120, 960], ["-panorama", 2000, null],
  ]) {
    for (const layer of ["sand", "pond"]) {
      if (layer === "pond" && !pondWidth) continue; // Both ultrawide crops use the same pond.
      const sizes = [];
      for (const light of ["", "-night"]) {
        const file = `/garden/preview/${layer}${light}${layout}.webp`;
        assert.ok(styles.includes(file), file);
        const { format, width, height, pages } = await sharp("out" + file).metadata();
        assert.equal(format, "webp");
        assert.equal(pages ?? 1, 1);
        assert.ok(width >= (layer === "sand" ? sandWidth : pondWidth), file);
        if (layer === "pond") assert.ok(height > width);
        sizes.push([width, height]);
      }
      assert.deepEqual(sizes[0], sizes[1]);
    }
  }
});

test("each card reuses its responsive preview for a legible first frame", async () => {
  const cards = home.match(/<img [^>]*srcset="\/previews\/[^>]*>/gi);
  assert.ok(cards?.length);
  assert.doesNotMatch(home, /<source [^>]*srcset="data:image\/gif/i);
  assert.doesNotMatch(home, /data:image\/webp;base64,/);
  const stills = new Map([...home.matchAll(/\.project-card img\[src="([^"]+)"\]:not\(\[data-loaded\]\)\{[^}]*url\((\/previews\/[^)]+)\)/g)]
    .map(([, src, data]) => [src, data]));
  for (const card of cards) {
    assert.doesNotMatch(card, /loading="lazy"/);
    assert.match(card, /fetchpriority="low"/i);
    // The alternate album cover is hidden on first paint.
    if (card.includes('class="next-cover"')) continue;
    const src = card.match(/ src="([^"]+)"/)?.[1];
    assert.ok(stills.has(src), `Missing first-frame image for ${src}`);
    assert.equal(stills.get(src), card.match(/srcset="([^ ]+)/i)?.[1]);
    const data = readFileSync("out" + stills.get(src));
    const still = await sharp(data).metadata();
    const full = await sharp("out" + src).metadata();
    assert.equal(still.format, "webp");
    assert.ok(still.width >= Math.min(full.width, full.width < full.height ? 160 : 500), src);
    assert.ok(Math.abs(still.height - still.width * full.height / full.width) <= 1, src);
    assert.ok(data.length < statSync("out" + src).size, src);
  }
});

test("the exported lamp clip stays out of the initial page and smaller than a second boulder", () => {
  const clip = "garden/lantern-swing.mp4";
  assert.ok(!home.includes(clip));
  assert.ok(statSync("out/" + clip).size < statSync("out/stones/stone-1-moon.webp").size);
  assert.deepEqual(readFileSync("out/" + clip), readFileSync("public/" + clip));
});

test("the lamp packet index matches the exported MP4 and covers the full swing in display order", () => {
  const clip = readFileSync("out/garden/lantern-swing.mp4");
  const track = JSON.parse(readFileSync("src/lib/lantern-frames.json", "utf8"));
  const { frames, duration } = JSON.parse(readFileSync("src/lib/lantern-swing.json", "utf8"));
  assert.equal(track.bytes, clip.length);
  assert.equal(track.config, clip.indexOf("avcC") + 4);
  assert.equal(track.length, clip.readUInt32BE(track.config - 8) - 8);
  assert.equal(track.codec, "avc1." + clip.toString("hex", track.config + 1, track.config + 4));
  assert.equal(track.start, clip.indexOf("mdat") + 4);
  assert.equal(track.samples.length, frames);
  // The encoder writes one video track with a variable sample size table.
  const sizes = clip.indexOf("stsz") + 16;
  const times = track.samples.map(([, time]) => time).sort((a, b) => a - b);
  let end = track.start;
  for (const [i, [size]] of track.samples.entries()) {
    assert.equal(size, clip.readUInt32BE(sizes + 4 * i));
    assert.equal(times[i], Math.round(i * duration * 1000 / frames));
    end += size;
  }
  assert.equal(end, clip.length);
});

test("the close-up has three samples per centimetre and no cut edges at the sand or water", async () => {
  const { data, info } = await sharp("out" + WEB_BANK.src).extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  const [, , w, h] = WEB_BANK.box;
  assert.deepEqual([info.width, info.height], [3 * w, 3 * h]);
  assert.ok(!data.subarray(0, info.width).some(Boolean));
  assert.ok(!data.subarray(-info.width).some(Boolean));
  const covered = new Uint8Array(info.width);
  for (let i = 0; i < data.length; i++) if (data[i] > 127) covered[i % info.width] = 1;
  assert.ok(covered.every(Boolean));
});

test("card previews are smaller and keep the original proportions and full-size option", async () => {
  const candidates = [...home.matchAll(/srcset="(\/previews\/[^ ]+) (\d+)w, (\/_next\/static\/media\/[^ ]+) (\d+)w"/gi)];
  assert.ok(candidates.length);
  for (const [, small, width, original, fullWidth] of candidates) {
    const preview = await sharp("out" + small).metadata();
    const full = await sharp("out" + original).metadata();
    assert.equal(preview.width, Number(width));
    assert.equal(full.width, Number(fullWidth));
    assert.ok(preview.width < full.width, small);
    assert.ok(Math.abs(preview.height - preview.width * full.height / full.width) <= 1, small);
    assert.ok(statSync("out" + small).size < statSync("out" + original).size, small);
  }
});

test("either light supplies the same stone and bank silhouettes to the rake", async () => {
  const alpha = (file) => sharp(file).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  for (const dir of ["public/shore", "public/stones", "public/garden"]) {
    const variants = readdirSync(dir).filter((file) =>
      (dir !== "public/garden" || file.startsWith("pebble-")) && /-(night|moon)(-\d+)?\.webp$/.test(file),
    );
    assert.ok(variants.length, dir);
    for (const file of variants) {
      const day = await alpha(dir + "/" + file.replace(/-(night|moon)/, ""));
      const night = await alpha(dir + "/" + file);
      assert.equal(day.info.width, night.info.width, file);
      assert.equal(day.info.height, night.info.height, file);
      assert.ok(day.data.equals(night.data), file);
    }
  }
});
