import { access } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("out");
export const origin = "https://preview.test";

// Use the same local export for stills and cold-load tests. No server or
// network requests are needed, and both lighting modes are reproducible.
export async function previewPage(browser, { width, height, scale = 1, night, reducedMotion = "reduce" }) {
  await access(path.join(root, "index.html"));
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: width < 760, hasTouch: width < 760, deviceScaleFactor: scale,
    timezoneId: "Europe/Dublin", reducedMotion,
  });
  // Only freeze the clock for captures. Scroll tests need native animation frames.
  if (night !== undefined) {
    await page.clock.setFixedTime(new Date(night ? "2026-01-15T22:00Z" : "2026-01-15T12:00Z"));
  }
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    const file = path.resolve(root, "." + (url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname)));
    if (url.origin !== origin || !file.startsWith(root + path.sep)) return route.abort();
    await route.fulfill({ path: file });
  });
  return page;
}
