// Run against the static export after npm run build.
import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { origin, previewPage } from "./loading-preview-page.mjs";

for (const mode of ["normal", "cancelled", "paused", "stalled"]) {
  test(`UniCAD remains interactive after a ${mode} project transition`, async t => {
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const page = await previewPage(browser, {
      width: 1440, height: 900, night: false, reducedMotion: "no-preference",
    });
    const project = origin + "/projects/unicad";
    const blocked = Promise.withResolvers();
    t.after(() => blocked.resolve());
    if (mode === "stalled") {
      // Hold the router payload but let a normal document request succeed.
      await page.route(project + ".txt*", async route => {
        await blocked.promise;
        await route.abort().catch(() => {});
      });
      await page.route(project, route => route.fulfill({ path: "out/projects/unicad.html" }));
    }
    await page.goto(origin + "/#projects");
    await page.waitForSelector("[data-garden-ready]");
    await page.locator('[data-project="unicad"] .project-name').click();
    if (mode === "cancelled" || mode === "paused") {
      await page.locator(".project-flight h1").evaluate((title, action) => {
        const animation = title.getAnimations()[0];
        if (action === "paused") animation.pause();
        else animation.cancel();
      }, mode);
    }
    await page.waitForURL(project, { timeout: 6500 });
    await page.locator(".pond-page .expand-shot").first().click({ timeout: 4000 });
    await page.locator("dialog[open]").waitFor({ timeout: 3000 });
    await page.keyboard.press("Escape");
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.wheel(0, 400);
    await page.waitForFunction(() => scrollY > 0, null, { timeout: 3000 });
    assert.equal(await page.locator(".project-flight").count(), 0);
    await page.getByRole("link", { name: /All projects/ }).click();
    await page.waitForURL(origin + "/#projects");
    await page.waitForSelector(".project-list:not([inert])", { timeout: 5000 });
    assert.equal(await page.locator(".project-flight").count(), 0);
  });
}
