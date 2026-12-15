// Run with Node 24 after npm run build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";

const home = readFileSync("out/index.html", "utf8");

test("the name links to the standalone About page and back without JavaScript", () => {
  const about = readFileSync("out/about.html", "utf8");
  const heading = (html) => html.match(/<h1\b[^>]*>(.*?)<\/h1>/s)?.[1];
  const signature = heading(home);
  assert.ok(signature);
  assert.match(signature, /<a\b[^>]*href="\/about"/);
  assert.equal(heading(about), signature.replace(/<\/?a\b[^>]*>/g, ""));
  assert.doesNotMatch(signature, /<svg/);
  assert.match(about, /<a\b[^>]*href="\/#garden"/);
  assert.match(about, /<a\b[^>]*href="\/#projects"/);
});

test("the opening garden preloads sand and leaves both shoreline exposures for later", () => {
  assert.match(home, /<link[^>]+rel="preload"[^>]+href="\/sand\.webp"/);
  const bank = home.match(/<img [^>]*data-src="\/shore\/[^>]+>/g);
  assert.ok(bank?.length);
  for (const tag of bank) assert.doesNotMatch(tag, /\ssrc(?:set)?=/i);
  assert.doesNotMatch(home, /<link[^>]+href="\/(shore|koi|previews)\//);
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
