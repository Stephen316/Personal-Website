# Project screenshots

The cards and detail pages share the source images in [site.ts](../src/content/site.ts).
Import a WebP from [screenshots](../src/content/screenshots) and add it to the
project’s `screenshots` array with an `alt` description. Omit the array to keep
the card text-only, as with SuperFit until an iPhone capture is available.

`npm run build` generates a half-width WebP for each screenshot in
`out/previews/`. The initial HTML lets the browser choose a preview or the
original based on the card width and display resolution. Cards request their
images at low priority. The export embeds the first frame of each visible
screenshot in the HTML, up to 512 px wide for landscapes and 164 px for each
phone in a row of three. Headings, copy and links stay in the page layout.
Project pages and zoom views use the original. Run
`node --test scripts/check-site-assets.mjs` after building to check the export.

## Loading preview

The garden uses stills from the actual sand and pond renderers until each
has painted. To refresh them after changing the artwork, run `npm run build`,
`npm run render:preview`, then `npm run build` again to copy the new assets into
the export. The capture script uses an installed Chrome with WebGL and reads
the export from disk. It writes the day and night layers for desktop and
mobile to `public/garden/preview/` and full-page references to
`build/loading-preview/`. Card and text changes appear on the next build
without recapturing the background.

The pond still follows the live parallax rate once the bank leaves the
screen. Reduced motion keeps the water aligned with the cards. Run
`node --test scripts/check-loading-preview.mjs` after building to exercise
both settings with scripts and lakebed downloads delayed in Chrome.

## Capture sources

| Project | Source |
| --- | --- |
| T3 Code | [Stephen’s fork](https://github.com/Stephen316/t3code) in a clean workspace with a sample draft. The two captures use the same conversation and viewport. Only the artwork changes. |
| UniCAD Kit | [Kit](https://github.com/TryUniCAD/Kit) running `available_adapters()` and `open_document()` on the FreeCAD verification example `RestoredForward.FCStd`. |
| RepoWorld | [Public feed](https://repo-hub.whop.site), signed out. |
| Equilibrium | [Website](https://equilibrium.ie), opening floor plan and five building stages. |
| DCU Live | [Mobile screenshots](https://github.com/Stephen316/DCU-Live/tree/main/site/img) of the day, week and deadlines views in dark mode. |
| Claude Hints | [VS Code extension](https://github.com/Stephen316/LearnwclaudeVSC) running in an isolated profile on a moving-average example. |

## RepoWorld feed

[RepoWorldFeed](../src/components/RepoWorldFeed.tsx) scrolls the centre column
with the project page. The card and reduced-motion view use the original
[screenshot](../src/content/screenshots/repoworld.webp).

When updating the capture, keep the 1424 × 910 frame. The
[next posts](../src/content/screenshots/repoworld-feed.webp) continue directly
below it at x = 388, including a 10 px gutter on either side of the 555 px
column. If the header height or column position changes, update the
[clip and alignment](../src/components/RepoWorldFeed.css) together.

## Equilibrium scroll preview

[EquilibriumStory](../src/components/EquilibriumStory.tsx) keeps the optimiser
screenshot as the poster for reduced motion, route transitions and browsers
without JavaScript. Keep that screenshot in the project editor.

The [building SVG](../src/components/EquilibriumBuilding.tsx) and
[floor movement](../src/lib/equilibrium.ts) use the separating floors from
Equilibrium's website revision `96c162e`. Later versions of the site removed
the lift. Each floor and its callout share an index and rise together as the
scroll position crosses the [scene centres](../src/lib/equilibrium.ts).
Only the highlighted floor and [readout](../src/components/EquilibriumJourney.tsx)
use the nearest whole index. Run `node --test scripts/check-equilibrium.mjs`
to check the intermediate positions in both directions and the responsive gaps.

## T3 Code album demo

The fork reads Spotify artwork on macOS. The portfolio uses two static captures
with sample artwork supplied to the fork’s background styles. Keep their framing
identical so the interface stays still during the 800 ms fade.

The [covers](../src/content/covers) are Pink Floyd’s [The Dark Side of the Moon](https://music.apple.com/us/album/the-dark-side-of-the-moon/1065973699)
and Tame Impala’s [The Slow Rush](https://music.apple.com/us/album/the-slow-rush/1497230760).
Keep the artwork inside the conversation area so the surrounding water stays visible.
