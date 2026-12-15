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
| Equilibrium | [Website](https://equilibrium.ie), optimiser section. |
| DCU Live | [Mobile screenshots](https://github.com/Stephen316/DCU-Live/tree/main/site/img) of the day, week and deadlines views in dark mode. |
| Claude Hints | [VS Code extension](https://github.com/Stephen316/LearnwclaudeVSC) running in an isolated profile on a moving-average example. |

## T3 Code album demo

The fork reads Spotify artwork on macOS. The portfolio uses two static captures
with sample artwork supplied to the fork’s background styles. Keep their framing
identical so the interface stays still during the 800 ms fade.

The [covers](../src/content/covers) are Pink Floyd’s [The Dark Side of the Moon](https://music.apple.com/us/album/the-dark-side-of-the-moon/1065973699)
and Tame Impala’s [The Slow Rush](https://music.apple.com/us/album/the-slow-rush/1497230760).
Keep the artwork inside the conversation area so the surrounding water stays visible.
