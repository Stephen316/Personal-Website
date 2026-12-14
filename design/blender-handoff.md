# Blender handoff for Stephen Harcourt’s Zen garden

Build an editable Blender scene for my portfolio’s Japanese dry garden and pond edge. Use it to render lightweight layers for the existing website. Keep the typography, text, navigation, transitions, interactive sand, petals, sound, koi, water and lantern toggle in the web app. Review the current garden in daylight and night mode before you start. Show me each meaningful iteration from the same camera.

## Camera and composition

- Lock the camera to a true orthographic view straight down the negative Z axis, with world +Y pointing up the screen. No tilt, perspective, horizon, visible undersides or side-facing lamp. Turn objects in 3D before lighting them.
- Use a 1440 × 900 hero reference. At 100 pixels per metre the frame is 14.4 m wide and 9 m tall. Centre the camera on the origin. A screen point (x, y) maps to ((x − 720) / 100, (450 − y) / 100, 0) in Blender.
- Leave the left side quiet for the name and introduction. Place the main stone at (1071, 472), its lower companion at (853, 526) and the pebble at (942, 643), approximately 271, 166 and 71 pixels wide. Use the actual outlines to leave a sliver of sand between stones. Check the mobile arrangement separately at 390 × 844 using the positions in `src/lib/garden.ts`.
- Centre the round paper lantern near (1296, 302), about 135 pixels across. Keep the ivory ribbed washi, worn brass, dark lacquer cap and legible crescent. Frame it with a pink cherry bough from the upper right. Render the bough and lantern separately so the button can move and respond.
- Extend the scene down to the curved moss bank. Use `src/lib/shoreline.ts` for the six boulders and the waterline. The shore uses its own design coordinates. Use `placePiece` to convert them to page coordinates. Preserve the space around the Projects heading.

## Materials and light

Start with [Poly Haven’s CC0 Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01). The mesh indices and rotations in `scripts/render-stones.mjs` describe the current renders. Keep each scan’s proportions. Partly bury the stones. Use rough, cool grey rock with quiet mineral variation. Let moss follow crevices, moisture and sheltered ledges. Add fine moss fibres along selected edges and contact patches where the bank meets the stones. Vary density and colour. Leave plenty of bare rock.

Use Cycles with a broad daylight sun high at upper left, soft sky fill and short contact shadows. In Blender coordinates the incoming ray travels along (+0.288, −0.526, −0.800). Shadows on screen fall down and right. Match the rake lighting in `src/lib/sand.ts`. Check with a plain grey material pass first. Use pale quartz sand as a shadow catcher and scale reference.

For night, preserve the camera and transforms. Use a cool sky and a warm, low-intensity area light inside the paper lantern. Let warm light catch the nearby rock faces and petals, fading across the sand. Keep a separate light pass for the lamp so the site can crossfade it. Avoid clipped highlights and black halos.

## Deliverables and checks

1. Save a packed, editable `.blend` with named collections, cameras, material nodes, lights and render settings. Include source credits and a repeatable export script.
2. Show the grey lighting study, textured daylight and lantern-lit night proofs in the actual page layout on desktop and phone. Include a shoreline close-up. Check for floating stones, inconsistent highlights, silhouette tangencies and double shadows.
3. Export aligned, transparent sRGB layers with straight alpha for each stone, moss patch, lamp and branch. Use matching crops for day and night. Keep cast shadows and light spill separate. Supply lossless masters, lightweight WebPs and a manifest of dimensions, anchors and filenames. Leave text, grooves, petals and water simulations out of the baked renders.
4. For the garden stones export a linear, colour-management-free height pass above the sand. Match `public/stones/heights.webp` with three 256 × 256 greyscale tiles stacked vertically in main, companion and pebble order. Map each full crop to one tile. Black is ground, white is one cropped image width above the ground. Keep the silhouette alpha exact for rake collisions.
5. Update aspect ratios in `src/lib/garden.ts` when crops change. Run `node scripts/build-shore-variants.cjs` after replacing the shore images. Verify rake, reset, keyboard lantern switching, night persistence, sound and the pond. Keep Blender and model downloads out of the browser runtime.
