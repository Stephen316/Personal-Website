// Run with Node 24 after npm run build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { WEB_BANK } from "../src/lib/shoreline.ts";

const home = readFileSync("out/index.html", "utf8");

test("the name and up arrow link to About and the down arrow still links to Projects without JavaScript", () => {
  const about = readFileSync("out/about.html", "utf8");
  const heading = (html) => html.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1];
  const signature = heading(home);
  assert.ok(signature);
  assert.match(signature, /<a\b[^>]*href="\/about"/);
  assert.equal(heading(about), signature.replace(/<\/?a\b[^>]*>/g, ""));
  assert.doesNotMatch(signature, /<svg/);
  const cues = [...home.matchAll(/<a\b[^>]*class="[^"]*\bscroll-cue\b[^"]*"[^>]*>.*?<\/a>/gs)].map(([a]) => a);
  const up = cues.find(a => a.includes('href="/about"'));
  assert.ok(up);
  assert.match(up, /class="arrow up".*<\/svg>\s*<span>About me<\/span>/s);
  const down = cues.find(a => a.includes('href="#projects"'));
  assert.ok(down);
  assert.match(down, /<span>Projects<\/span>\s*<svg[^>]*class="arrow down"/);
  assert.match(about, /<a\b[^>]*href="\/#garden"/);
  assert.match(about, /<a\b[^>]*href="\/#projects"/);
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

test("the opening garden preloads sand and leaves both shoreline exposures for later", () => {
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
