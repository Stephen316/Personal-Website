// Run after npm run build with Chrome installed. Render the exported site
// without a server and keep the two canvas layers separate from the copy.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { origin, previewPage } from "./loading-preview-page.mjs";

const assets = "public/garden/preview";
const captures = "build/loading-preview";
// Match the compositions in garden.css. Each initial view needs one pair.
const layouts = [
  { name: "", width: 1440, height: 900 },
  { name: "-narrow", width: 390, height: 844, scale: 2 },
  { name: "-compact", width: 600, height: 770 },
  { name: "-portrait", width: 820, height: 1060 },
  { name: "-wide", width: 2240, height: 960 },
];
const browser = await chromium.launch({ channel: "chrome" });

async function render({ name, width, height, scale = 1 }, night) {
  const suffix = `${night ? "-night" : ""}${name}`;
  const page = await previewPage(browser, { width, height, scale, night });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin);
  await page.waitForSelector(".garden[data-garden-ready] .pond-floor canvas[data-painted]", { state: "attached" });
  await page.waitForFunction(() => document.querySelector(".garden-bank img[data-loaded]") &&
    [...document.querySelectorAll(".project-card img")].every(i => i.complete && i.naturalWidth));
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.locator("html[data-night]").count(), Number(night));
  const box = await page.locator(".garden-sand").boundingBox();
  assert.equal(box.width, width);
  const screenshot = () => page.screenshot({ fullPage: true, animations: "disabled" });

  // Save a full, readable reference as well. Text stays in HTML in the
  // deployed preview, so a change of copy or viewport never distorts it.
  await sharp(await screenshot())
    .webp({ quality: 92, smartSubsample: true }).toFile(`${captures}/home${suffix}.webp`);

  const water = await page.locator(".pond-floor canvas").evaluate(canvas => canvas.toDataURL().split(",")[1]);
  // Keep the original shadow, branch, petals, lantern and controls in their
  // responsive CSS positions. Only capture what the canvases normally paint.
  await page.addStyleTag({ content: `
    .garden::before, .garden .masthead, .hero, .garden .blossoms, .garden-bank,
    #projects, .garden footer { visibility: hidden !important; }
    .garden-sand { clip-path: none !important; }
  ` });
  const sand = sharp(await screenshot()).extract({
    left: 0, top: 0, width: Math.round(box.width * scale), height: Math.round(box.height * scale),
  });
  assert.deepEqual(errors, []);
  await page.close();
  const save = (image, layer, limit) => image.resize({ width: Math.min(width, limit), withoutEnlargement: true })
    .webp({ quality: 85, effort: 5, smartSubsample: true }).toFile(`${assets}/${layer}${suffix}.webp`);
  const files = await Promise.all([
    save(sand, "sand", 1120),
    save(sharp(Buffer.from(water, "base64")), "pond", 960),
  ]);
  console.log(`home${suffix}`, files.map(image => `${image.width}×${image.height} (${image.size} bytes)`).join(", "));
}

try {
  await mkdir(assets, { recursive: true });
  await mkdir(captures, { recursive: true });
  for (const layout of layouts) {
    for (const night of [false, true]) await render(layout, night);
  }
} finally {
  await browser.close();
}
