# Project screenshots

The cards and detail pages use the same images from [site.ts](../src/content/site.ts).
Import a WebP from [screenshots](../src/content/screenshots) and add it to the
project’s `screenshots` array with an `alt` description. Omit the array to keep
the card text-only, as with SuperFit until an iPhone capture is available.

## Capture sources

| Project | Source |
| --- | --- |
| T3 Code | [Stephen’s fork](https://github.com/Stephen316/t3code) in a clean workspace with a sample draft. The two captures use the same conversation and viewport. Only the artwork changes. |
| UniCAD Kit | [Kit](https://github.com/TryUniCAD/Kit) running `available_adapters()` and `open_document()` on the FreeCAD verification example `RestoredForward.FCStd`. |
| RepoWorld | [Public feed](https://repo-hub.whop.site), signed out. |
| Equilibrium | [Website](https://equilibrium.ie), opening floor plan and five building stages. |
| DCU Live | [Mobile screenshots](https://github.com/Stephen316/DCU-Live/tree/main/site/img) of the day, week and deadlines views in dark mode. |
| Claude Hints | [VS Code extension](https://github.com/Stephen316/LearnwclaudeVSC) running in an isolated profile on a moving-average example. |

## Equilibrium scroll preview

[EquilibriumStory](../src/components/EquilibriumStory.tsx) uses the optimiser
screenshot for the poster and desktop header. Keep it in the project editor.
The floor plan draws from a local SVG. Scrolling moves the explanation past
the building and changes the highlighted floor and readout together.

The two WebP strips in [screenshots](../src/content/screenshots) use the
same row order. The first 150 pixels hold the wordmark and scroll cue, plus
the phone header. Five 630-pixel rows follow in rooftop, sensors, optimiser,
panel and operating response order. The desktop strip is 1424 pixels wide,
with the diagram starting at x = 620. The portrait strip is 420 pixels wide
at 1.5× resolution, with the diagram and readout above the copy. Keep the
crop coordinates in [the stylesheet](../src/components/EquilibriumStory.css)
in these logical pixels when refreshing the captures.

## T3 Code album demo

The fork reads Spotify artwork on macOS. The portfolio uses two static captures
with sample artwork supplied to the fork’s background styles. Keep their framing
identical so the interface stays still during the 800 ms fade.

The [covers](../src/content/covers) are Pink Floyd’s [The Dark Side of the Moon](https://music.apple.com/us/album/the-dark-side-of-the-moon/1065973699)
and Tame Impala’s [The Slow Rush](https://music.apple.com/us/album/the-slow-rush/1497230760).
Keep the artwork inside the conversation area so the surrounding water stays visible.
