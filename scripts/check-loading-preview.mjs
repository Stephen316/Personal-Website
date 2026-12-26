// Run with Node 24 and Chrome after npm run build.
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { POND_PARALLAX, shoreFrame } from "../src/lib/shoreline.ts";
import { origin, previewPage } from "./loading-preview-page.mjs";

test("the garden selects artwork for the screen density and upgrades on rotation", async t => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  for (const scale of [2, 3]) {
    const page = await previewPage(browser, { width: 390, height: 844, scale, night: false });
    const urls = new Set();
    page.on("request", request => urls.add(new URL(request.url()).pathname));
    await page.goto(origin);
    await page.waitForSelector(".garden[data-garden-ready]");
    const branches = [...urls].filter(path => /\/cherry-mobile(-480)?\./.test(path));
    assert.equal(branches.length, 1);
    assert.equal(branches[0].includes("-480."), scale === 2);
    assert.ok(urls.has("/sand-480.webp") && !urls.has("/sand.webp"));
    // The stone canvas caps its backing store at twice the CSS size.
    assert.ok(urls.has("/stones/stone-1-320.webp") && !urls.has("/stones/stone-1.webp"));
    const upgraded = Promise.all(["/sand.webp", "/stones/stone-1.webp", "/stones/stone-1-relief.webp"]
      .map(path => page.waitForResponse(origin + path)));
    await page.setViewportSize({ width: 1024, height: 768 });
    await upgraded;
    await page.close();
  }
});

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
    const lighting = new Set();
    let reflection = false;
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/garden/preview/sand")) requests.add(path);
      const asset = path.match(/^\/_next\/static\/media\/((?:cherry|lantern|beam)[\w-]*)\.[^.]+\.webp$/);
      if (asset) lighting.add(asset[1]);
      if (path === "/garden/lantern-swing.mp4") reflection = true;
    });
    await page.goto(origin);
    await page.waitForSelector(".garden[data-garden-ready]");
    assert.deepEqual([...requests], [`/garden/preview/${crop}.webp`]);
    assert.equal(reflection, night && width >= 760, `reflection at ${crop}`);
    // The daylight bough doubles as the reflection at night. The other
    // daylight files must all match the selected bough and stay lazy.
    const variant = width < 760 ? "-mobile" : "";
    const bough = "cherry" + variant;
    const size = width === 390 ? "-480" : width === 1440 ? "-768" : "";
    const beam = "beam" + variant;
    const lamp = "lantern" + variant;
    const daylight = [bough + size, bough + "-shadow", beam, beam + "-shadow", lamp, lamp + "-lighting"];
    assert.deepEqual(lighting, new Set(night ? [bough + size, bough + "-night" + size] : daylight), crop);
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
    if (night) {
      await page.locator(".lantern").click();
      await page.waitForSelector("html:not([data-night])");
      assert.deepEqual(lighting, new Set([...daylight, bough + "-night" + size]), crop);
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

test("the first rake stroke, reset and lantern work before hydration and survive handoff", async t => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  for (const width of [390, 1440]) {
    const page = await previewPage(browser, { width, height: 844, night: false });
    const scripts = Promise.withResolvers();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*.js", async route => { await scripts.promise; await route.fallback(); });
    try {
      await page.goto(origin, { waitUntil: "commit" });
      await page.waitForFunction(() => !!document.querySelector(".opening-rake")?.finishOpening);
      const rake = page.locator(".rake");
      if (await rake.getAttribute("aria-pressed") !== "true") await rake.click();
      await page.evaluate(() => document.fonts.ready);
      const patch = () => page.screenshot({ clip: { x: 65, y: 360, width: 100, height: 120 } });
      const stroke = async () => {
        await page.mouse.move(60, 420);
        await page.mouse.down();
        await page.mouse.move(175, 420, { steps: 5 });
        await page.mouse.up();
        await page.waitForFunction(() => document.querySelector(".opening-rake")
          .getContext("2d").getImageData(65, 360, 100, 120).data.some((v, i) => i % 4 === 3 && v));
      };
      await stroke();
      const visible = await patch();
      await page.locator(".reset").click();
      assert.equal(await page.locator(".opening-rake").evaluate(c => c.width), 0);
      assert.ok(!visible.equals(await patch()), "the preview covered the stroke");
      await page.locator(".sound").click();
      await page.locator(".lantern").click();
      await page.waitForSelector("html[data-night]");
      await stroke();
      scripts.resolve();
      await page.waitForSelector(".garden[data-garden-ready]");
      assert.equal(await page.locator(".sound").getAttribute("aria-pressed"), "true");
      await page.locator(".sound").click();
      assert.equal(await page.locator(".sound").getAttribute("aria-pressed"), "false");
      assert.equal(await rake.getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator(".opening-rake").evaluate(c => c.width), 0);
      const pixels = () => page.locator(".blue-hour > canvas").evaluate(c =>
        Array.from(c.getContext("2d").getImageData(65, 360, 100, 120).data));
      const drawn = await pixels();
      await page.locator(".reset").click();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const restored = await pixels();
      assert.ok(drawn.filter((v, i) => v !== restored[i]).length > 500, "early stroke was lost");
      assert.deepEqual(errors, []);
    } finally {
      scripts.resolve();
      await page.close();
    }
  }
});
