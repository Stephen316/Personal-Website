// Run with Node 24 and Chrome after npm run build.
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { POND_PARALLAX, shoreFrame } from "../src/lib/shoreline.ts";
import { origin, previewPage } from "./loading-preview-page.mjs";

for (const viewport of [
  { width: 1440, height: 900, reducedMotion: "no-preference" },
  { width: 390, height: 844, scale: 2, reducedMotion: "no-preference" },
  { width: 375, height: 667, scale: 2, reducedMotion: "reduce" },
]) {
  const { width, height, reducedMotion } = viewport;
  test(`pond preview follows the live scroll position at ${width} × ${height} (${reducedMotion})`, async t => {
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
    const before = await sample((base + amp + bottom.y) / 2);
    textures.resolve();
    const canvas = page.locator(".pond-floor canvas[data-painted]");
    await canvas.waitFor({ state: "attached" });
    const after = await canvas.evaluate(el => ({
      water: el.getBoundingClientRect().top,
      cards: document.querySelector(".project-list").getBoundingClientRect().top + scrollY,
    }));
    assert.ok(Math.abs(before.water - after.water) < 1, "the pond jumped when WebGL took over");
    assert.equal(after.cards, bank.cards);
  });
}
