// Run with Node 24 and Chrome after npm run build.
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { POND_PARALLAX, shoreFrame } from "../src/lib/shoreline.ts";
import { origin, previewPage } from "./loading-preview-page.mjs";

test("the garden keeps its proportions on ultrawide screens and only loads the assets in use", async t => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  let reference;
  for (const [width, height, night, crop] of [
    [390, 844, false, "sand-narrow"],
    [390, 844, true, "sand-night-narrow"],
    [1440, 900, false, "sand"],
    [1920, 960, true, "sand-night"],
    [1920, 810, false, "sand-wide"],
    [1920, 810, true, "sand-night-wide"],
    [2560, 720, true, "sand-night-panorama"],
  ]) {
    const page = await previewPage(browser, { width, height, night, reducedMotion: "no-preference" });
    const requests = new Set();
    let reflection = false;
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/garden/preview/sand")) requests.add(path);
      if (path === "/garden/lantern-swing.mp4") reflection = true;
    });
    await page.goto(origin);
    await page.waitForSelector(".garden[data-garden-ready]");
    assert.deepEqual([...requests], [`/garden/preview/${crop}.webp`]);
    assert.equal(reflection, night && width >= 760, `reflection at ${crop}`);
    if (night) {
      const error = await page.evaluate(() => {
        const centre = selector => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2];
        };
        const [x, y] = centre(".lantern");
        return Math.max(...[".light-pool", ".lamp-vignette"].map(selector => {
          const [cx, cy] = centre(selector);
          return Math.hypot(cx - x, cy - y);
        }));
      });
      assert.ok(error < .1, `lantern off centre by ${error}px at ${crop}`);
    }
    if (crop === "sand" || width > 2 * height) {
      // Measure the opaque stone silhouettes, excluding translucent cast
      // shadows. Express every distance in lantern diameters.
      const group = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const lamp = box(".lantern");
        const canvas = document.querySelector(".garden-stones");
        const w = canvas.width;
        const { data } = canvas.getContext("2d").getImageData(0, 0, w, innerHeight);
        let left = w, top = innerHeight, right = 0, bottom = 0;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] !== 255) continue;
          const x = (i >> 2) % w, y = Math.floor((i >> 2) / w);
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        return [box(".bough-pivot").width, box(".light-pool").width,
          left - lamp.left, top - lamp.top, right - lamp.left, bottom - lamp.top]
          .map(distance => distance / lamp.width);
      });
      reference ??= group;
      group.forEach((value, i) => assert.ok(Math.abs(value - reference[i]) < .025,
        `${width} × ${height} changed the garden proportions: ${group}`));
    }
    await page.close();
  }
});

for (const viewport of [
  { width: 1440, height: 900, reducedMotion: "no-preference" },
  { width: 390, height: 844, scale: 2, reducedMotion: "no-preference" },
  { width: 375, height: 667, scale: 2, reducedMotion: "reduce" },
  { width: 1280, height: 720, reducedMotion: "no-preference", openProject: true },
]) {
  const { width, height, reducedMotion, openProject } = viewport;
  const mode = openProject ? "open project while loading" : reducedMotion;
  test(`pond preview follows the live scroll position at ${width} × ${height} (${mode})`, async t => {
    const browser = await chromium.launch({ channel: "chrome" });
    const scripts = Promise.withResolvers();
    const textures = Promise.withResolvers();
    t.after(async () => {
      scripts.resolve();
      textures.resolve();
      await browser.close();
    });
    const page = await previewPage(browser, viewport);
    // Scroll before hydration and again while WebGL waits for its lakebed.
    await page.route("**/*.js", async route => { await scripts.promise; await route.fallback(); });
    await page.route("**/garden/lakebed*.webp", async route => { await textures.promise; await route.fallback(); });
    await page.goto(origin, { waitUntil: "commit" });
    await page.waitForSelector(".project-list", { state: "attached" });
    await page.evaluate(() => document.fonts.ready);

    const { base, amp } = shoreFrame(width, height);
    const rate = reducedMotion === "reduce" ? 0 : POND_PARALLAX;
    const sample = async top => {
      const state = await page.evaluate(async y => {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const floor = document.querySelector(".pond-floor");
        const style = getComputedStyle(floor, "::before");
        const offset = style.transform === "none" ? 0 : new DOMMatrix(style.transform).m42;
        return {
          y: scrollY, image: style.backgroundImage,
          water: floor.getBoundingClientRect().top + parseFloat(style.top) + offset,
          cards: document.querySelector(".project-list").getBoundingClientRect().top + scrollY,
        };
      }, top);
      const expected = Math.floor(base - 1.3 * amp) - state.y + Math.max(0, state.y - base - amp) * rate;
      assert.match(state.image, /\/garden\/preview\/pond/);
      assert.ok(Math.abs(state.water - expected) < 1, `scroll ${state.y}: expected ${expected}, saw ${state.water}`);
      return state;
    };
    const bank = await sample(base - 10);
    const bottom = await sample(1e6);
    assert.equal(bottom.cards, bank.cards);
    scripts.resolve();
    await page.waitForSelector(".pond-floor canvas", { state: "attached" });
    const before = await sample(openProject ? bottom.y : (base + amp + bottom.y) / 2);
    if (openProject) {
      await page.locator(".project-name").last().click();
      const fixed = page.locator(".pond-backdrop.fixed");
      await fixed.waitFor({ state: "attached" });
      const pinned = await fixed.evaluate(el => {
        const style = getComputedStyle(el, "::before");
        return { image: style.backgroundImage, water: parseFloat(style.backgroundPositionY) };
      });
      assert.equal(pinned.image, before.image);
      assert.ok(Math.abs(pinned.water - before.water) < 1, "opening a project lost the preview offset");
    }
    textures.resolve();
    const canvas = page.locator(".pond-backdrop canvas[data-painted]");
    await canvas.waitFor({ state: "attached" });
    const water = await canvas.evaluate(el => el.getBoundingClientRect().top);
    assert.ok(Math.abs(before.water - water) < 1, "the pond jumped when WebGL took over");
    if (!openProject) {
      assert.equal(await page.locator(".project-list").evaluate(el => el.getBoundingClientRect().top + scrollY), bank.cards);
    }
  });
}
