# Stephen Harcourt’s garden

Open [Harcourt.blend](Harcourt.blend) in Blender 5.2. All 20 texture files are packed. Frame 1 shows a gold sun in daylight. Frame 2 shows a crescent in lantern light. Use rendered viewport shading or F12 to see the materials. Use the Outliner to select a stone, pebble, flower mesh, bamboo spiral, chain link or light. The linked shoreline pebbles share 48 worn forms. Make a mesh single-user before sculpting an individual copy.

The locked Hero camera looks along −Z, with +Y up, an orthographic width of 14.4 m and a 1440 × 900 frame. The Bank camera has the same orientation and scale. The quartz bed is the Z = 0 receiver. The waterline curve is a viewport guide. A still surface gives the Bank camera a depth reference and is disabled during layer export. Sand grooves, loose petals, water, fish, interface and sound remain live on the page.

## Tide stone and moss

See the three stones in [daylight](proofs/tide-day.png), [lantern light](proofs/tide-night.png) and the [homepage thumbnail](proofs/tide-homepage.png). The close-ups show the [exposed rock](proofs/tide-rock.png) and a [moss bed](proofs/tide-moss.png) on the main boulder. [Individual shoots](proofs/tide-shoots.png) show how the leaves taper off at the edge of a patch.

Open **Shading** with `stone-1` selected. Press Home over the [Shader Editor](proofs/tide-shader.png) to frame the nodes. The three stones share one [material](../../scripts/blender/stone_shader.py).

- **Soft moss | raised beds** is an editable [Geometry Nodes modifier](../../scripts/blender/moss_growth.py) after subdivision. Weight paint `Moss beds` on a stone to move its patches. `Moss depth (m)` scales the continuous layer along the folds. It starts at 0.068 on the boulder, 0.043 on the smaller stone and 0.032 on the pebble. `Shoots per m²` sets the peak density of the instanced nine-leaf stems. They grow shorter and farther apart towards the edge. Set the density to zero to inspect the surface underneath.
- **Moss on ledges** adds individual tufts in the Shader Editor. `Moss height (m)` starts at 0.009 and drives true displacement from the tuft profile and the 16-bit Moss 001 height scan. `Moss normal` starts at 0.62 and controls the OpenGL slopes. `Moss bump` starts at 0.435 and picks out the finer leaf edges. Set each control to zero to isolate its contribution. `Spread` changes the fine fringe beyond the modeled beds.
- **Colour variation** combines the leaf colours in Moss 001 with the slope of each ledge. Sheltered patches stay deep green and the more exposed tips turn olive and gold. Lower the slider to reduce the variation without moving the moss.
- **Weathered stone** uses the individual markings in each 8K scan. `Minerals` controls the ochre traces and pale flecks. `Fissures` darkens, roughens and lowers the recesses measured in Rock 050. Both controls are inside the [stone shader](../../scripts/blender/stone_shader.py).
- **Roughness** starts at 0.595 for a dry surface. Set it to 0.565 to remove the dry offset from the underlying scan. The specular IOR level of 0.38 inside **Weathered basalt** softens sun glints on bare rock.
- **Grain normal** blends the mineral detail into the 8K tangent normal. `Relief (m)` scales the 16-bit rock height and the depth of the fissures. The mineral maps stay anchored to the original mesh. The moss maps follow the raised surface and its changing normals.
- **Physical displacement** adds the two heights in metres and softens mineral relief under dense moss. The lift follows the camera axis to preserve the outline and sand contact. Cycles uses Displacement Only with explicit bump nodes for minerals and moss. This keeps small changes in height from producing a second, exaggerated bump. The joined scans share vertices across UV seams. Catmull–Clark runs at level 2 in the viewport, level 4 for the final boulder and level 3 for both companions.
- **Sand contact** inside **Weathered stone** controls dust on the lowest faces. Select any `Sand rise` mesh to adjust `Grit` and `Contact` in **Settled quartz**. The [sand close-up](proofs/tide-contact.png) shows where the [banks](../../scripts/blender/bank_surface.py) rise against the rock.
- **Blue hour | soft skylight** illuminates the three stones from the left at night. It stays fixed as the lantern swings. Light linking keeps it off the sand, cherry and paper shade.

After saving the scene, run `python scripts/blender/render.py --stones` with `ffmpeg` and `ffprobe` on the path. This refreshes the three stones, sand contacts, shadows, height atlas and moving lantern reflection. The page uses the rendered layers, so it never downloads the source maps.

Run `blender -b design/garden/Harcourt.blend --python-exit-code 1 -P scripts/blender/stone_proofs.py` to refresh the [six reference views](../../scripts/blender/stone_proofs.py) without moving the cameras in the saved file. The homepage thumbnail and Shader Editor screenshot are separate captures.

Run `blender -b design/garden/Harcourt.blend --python-exit-code 1 -P scripts/blender/check_stones.py` to test the stones. The [check](../../scripts/blender/check_stones.py) looks for open seams above the sand and measures the height above the unmodified rock. It compares renders with and without the shoots to check that the leaves stand above the moss. It also tests displacement, the OpenGL normal map, tip bump, pigment and exposed mineral detail independently in Cycles. It leaves the saved file unchanged.

## Review

The [Hero day](cycles/hero-day.webp) and [night](cycles/hero-night.webp) renders include the updated stones. The earlier web studies below record previous versions of the garden. See the current [sun](masters/lantern-day.png), [crescent](masters/lantern-night.png) and [rosewood arm](masters/beam-day.png) in the transparent masters.

### Denoised Cycles renders

The locked cameras share the original framing at twice the reference resolution. Each 2880 × 1800 master is a 16-bit RGB PNG in the AgX display transform. The same-size WebPs are review copies. The Bank camera shows the still water reference. Loose petals, raked grooves, the koi and interface remain live in the website.

| Camera | Daylight | Lantern light |
| --- | --- | --- |
| Hero | [PNG](cycles/hero-day.png) · [WebP](cycles/hero-day.webp) | [PNG](cycles/hero-night.png) · [WebP](cycles/hero-night.webp) |
| Bank | [PNG](cycles/bank-day.png) · [WebP](cycles/bank-day.webp) | [PNG](cycles/bank-night.png) · [WebP](cycles/bank-night.webp) |

Run `python scripts/blender/render.py --stills` for the four camera renders. Run `python scripts/blender/render.py --compare` for paired crops with the same seed and lighting. The Denoising tab in [the gallery](Proofs.html) switches between the original and filtered samples. The comparison WebPs are lossless at 8 bits per channel. The 16-bit comparison files stay in `build/cycles-check`.

The render scripts apply OpenImageDenoise at high quality with accurate prefiltering and colour, albedo and normal passes. Adaptive sampling starts after 32 samples at a noise threshold of 0.0035. The full cameras allow up to 256 samples in daylight and 384 at night. Transparent colour layers use up to 192 daylight and 256 night samples. The scripts leave the saved artist file unchanged. Geometry, collision heights and mask data bypass colour denoising.

### Website and modelling studies

[Compare the page proofs](Proofs.html) at 1440 × 900 and 390 × 844. The grey study overrides the rendered models and keeps the live page elements. The [moss detail](proofs/moss-detail.png) shows a 4.8 m crop on quartz. [Construction](proofs/construction.png) and [wireframe](proofs/wireframe.png) use a temporary inspection angle to show the suspension and mesh topology. That angle is never used for site assets.

The companion sits 6 cm farther left than the first study to reveal the sand between the outlines. The lantern hangs from a rosewood arm, a bronze fork and four alternating links. Its lowest point is 38 cm above the receiver. The six shoreline collections hold 866 individually editable stones. The site draws one continuous crop per lighting state so a stack can cross an editing boundary. A shared waterline reference preserves registration when the viewport changes.

The [folded washi](../../scripts/blender/lantern.py) follows a single bamboo spiral. The mesh attribute `Paper backing` marks the strip and overlapping paper seams so they filter the warm light. Two keyed meshes switch the cap inlay between a disc with eight triangular rays and a crescent. The website fades between the rendered images. During colour export the arm casts a shadow on the paper and catches its glow. Each remains a separate transparent layer so the shade can move on hover.

### Raked quartz

Run `python scripts/blender/render.py --sand` to compare the live shading with Cycles. The [study](../../scripts/blender/raked_sand.py) temporarily replaces the flat receiver with ridges spaced 14.04 cm apart. The full cut has 1.2 cm amplitude, or 2.4 cm from trough to crest. Frames 1 and 2 use the packed sun, sky and lantern. Uniform quartz isolates the change in light from the grain.

The [comparison](../../scripts/check-sand-light.mjs) measures the RGB change from flat sand at each pixel before the daylight canopy is applied. Six directions at 30° intervals supplied the lighting fit. A half-depth cut at 75° and fresh tine profiles at 15° and 105° check it on other shapes and angles. To repeat just the comparison, run `node scripts/check-sand-light.mjs` with the renders in `build/raked-sand`.

The level amber disk casts the original left-hand falloff in every direction. The [light shader](../../scripts/blender/lantern.py) and [sand renderer](../../src/lib/sand.ts) use the same ratio of horizontal distance to height. The site measures the lamp position on each layout and uses the stone heights to estimate how much of the disk reaches the bed. The rake updates slopes and short shadows only around the edited patch. The two lighting states share one height field, so switching the lantern preserves every stroke.

The sweeps, stone rings, shoreline and fresh strokes share one tine profile. Each channel displaces sand into two shoulders. In deep shade the sky separates ridges from troughs. Near the lantern, the wall angled between the lamp and the overhead camera catches a warm reflection. A cool vignette darkens the edges. The Cycles comparison sets `shadowContrast` to zero for the uniform quartz study. The garden tests compare preset and freshly drawn grooves under the same light at phone and desktop spacing.

The quartz tile starts at Blender’s world origin, pixel (720, 450) in the Hero camera. At night, one lookup gives the slope response on uniform quartz. A second lookup adds the colour difference measured on the textured Hero bed at the same flat irradiance. This keeps the falloff of the paper lantern independent of the direction of a rake stroke. The pond keeps its green base and reflections, with a CSS filter dimming the canvas at night.

### Lantern swing

Run `python scripts/blender/render.py --lantern-swing` with `ffmpeg` and `ffprobe` on the path to rebuild the [silent MP4](../../public/garden/lantern-swing.mp4) and its [packet index](../../src/lib/lantern-frames.json). [Cycles](../../scripts/blender/lantern_swing.py) samples the night rig at 26 equal angles around the outer brass pin. The camera stays on the boulder while the rig moves relative to it. Only the changing reflection needs a video. The sand computes the same radial light at rest and in motion. [The encoder](../../scripts/blender/pack_swing.py) checks the decoded colours against the renders in `build/lantern-swing`.

The [garden pan](../../src/lib/gardenPan.ts) holds the pin fixed in the viewport while the arm turns through 102° in 560 ms. The paper, its shadow and the pool of light follow the same arc between video samples. The page and Blender share the [hinge, angle and camera timing](../../src/lib/lantern-swing.json). Rebuild the clip after changing them. Each gesture starts or reverses the trip, which continues to Home or About after input stops. Daylight, reduced motion and phone layouts skip the clip.

At night [the renderer](../../src/lib/lanternSwing.ts) decodes the clip in one pass with WebCodecs. Browsers without the required decoder can read the same file through a video element. Phones use the moonlit stones because they sit outside the pool.

The rake saves the moonlit sand under the resting lamp as each stroke changes it. During the swing the renderer projects the moving light onto those grains and traces the shadow against the current stone positions. The broad highlight eases back to moonlight over the [whole arc](../../src/lib/lanternArc.ts). The warm spill stays at full strength until the centre of the lamp crosses the right edge and fades out as the arm finishes turning. Only the changing reflection covers the original rock texture. If the clip is still loading or unavailable, the light follows the same path and the boulder fades to its moonlit exposure.

The [sand overlap](../../src/components/AboutView.css) uses CSS gradients so the first upward scroll can reveal the sand immediately. At night the [Home vignette](../../src/app/globals.css) fades into a continuation of About's moonlight. The two surfaces share the same light across the join, including the lighter shade on phones. Run `node scripts/render-about-masks.mjs` to rebuild the daylight canopy fade. The two About stones share their rendered rake marks across the pan and the landing. [A worker](../../src/lib/aboutRake.worker.ts) draws them at the current layout size and exits when both are ready.

### Daylight

The sun shines from the upper left with a 6.4° spread. Cooler skylight fills the shadows. The page uses the same direction for the rake grooves, with separate shadow passes for the suspended lantern, cherry bough, rocks and bank. The paper transmits more light than the solid arm.

The site pairs warm daylight sand with the three cool grey Tide renders. For the other colour layers, [export.py](../../scripts/blender/export.py) hides neighbouring objects only from camera rays. The blossom shadows on the paper, reflected light on the arm and contacts among the moss and pebbles are baked into the visible surfaces. The bank’s projected shadows sit underneath all the coloured layers so they reach only exposed sand.

[receivers.py](../../scripts/blender/receivers.py) adds the bough, beam and lantern to uniform quartz in order. Each pair of exposures records the extra shade from one object, including overlaps. [pack.py](../../scripts/blender/pack.py) converts these differences into translucent colour. The asset check composites the WebPs over the clear receivers and compares the shaded pixels with Cycles. Run the full export once to populate these passes before using `--pack-only` with an older cache.

The lantern expands around the pin in the last chain link. The arm and bough stay in place as the paper moves through their shadows. [The lighting sheet](masters/lantern-lighting.png) stacks three projections on the quartz at rest, on hover and on press, followed by two changes in light on the paper. CSS blends the tiles as the shade changes size. The paper and metal retain their full resolution. Keep `PAPER_SCALES` in [lantern.py](../../scripts/blender/lantern.py) in sync with `.lantern-paper` in [globals.css](../../src/app/globals.css).

Run `python scripts/blender/render.py --lantern-motion` to make an editable close-up in `build/lantern-response/Lantern.blend`. The timeline holds each pose for inspection. The website uses the lighting sheet alone for this motion and waits for a press or keyboard focus before loading the other time of day.

The [landscape](masters/canopy.png) and [portrait](masters/canopy-portrait.png) maps add soft tree shade across the full sand bed and bank. The export reads the blue channel of the packed garden panorama to separate leaves from sky. The `canopy` function in [pack.py](../../scripts/blender/pack.py) frames the foliage, softens the shadows and fades the map to white at the pond. The page multiplies this map over the garden beneath the controls. Warm, refracted sunlight continues into the shallow water and fades out with depth and at dusk.

The pan to About continues those maps above the garden. The [wide extension](masters/canopy-extended.png) and [portrait extension](masters/canopy-portrait-extended.png) keep the entire original at the bottom. ImageGen supplied the new upper third. Only those added rows are exported as `-north.webp` strips using Sharp at quality 98 with smart subsampling. The overlap uses the existing garden WebP at the same scale. After a build, `node --test scripts/check-site-assets.mjs` verifies that the original pixels are identical and checks the compressed strips against the new rows.

## Suhama

The [Kyoto Sento Imperial Palace pebble beach](https://kyoto-gosho.kunaicho.go.jp/en/garden-detail/4D47) informed the long bend and flattened stone shapes. The [Kyoto Imperial Palace garden](https://kyoto-gosho.kunaicho.go.jp/en/garden/2B2) informed the planting. The photographs serve as references only.

The 462 stones in the original two courses have a median span of 22 cm, up from 9.7 cm in the earlier pond proof. This measures the longer side of each turned stone’s top-down bounding box. The two versions use the same camera and bank. The revised bed adds 126 stones in the shallows, 63 in moss, 64 on sand and 151 along the transitions. A separate mesh holds 18,800 gravel chips, each with a bevel and a buried foot.

[Shore placement](../../scripts/blender/shore_stones.py) samples the gravel bed and both sides of each stone on a centimetre grid. The lower course sits partly buried. An upper course settles into hollows between stones. This approximates contact. The 48 worn forms sample twelve regions within the schist scan’s UV islands. Each stone has a dry or damp finish.

Compare the [gravel lip](proofs/sand-before.png) with the [regraded junction](proofs/sand-detail.png) across the same 1.6 m of bank. The graded surface uses the vertex attribute `Gravel cover` to let quartz show through between stones. `Chip relief` keeps each small shadow attached to the local slope. The rake reads the combined silhouettes of the gravel, stones and moss, leaving gaps open.

[Moss placement](../../scripts/blender/shore_moss.py) follows the rock footprints across all 14.4 m. The surface clings to opposing ledges in the narrow gaps. The moss itself has a median thickness of about 18 mm before the fine shoots. Its three editable meshes share the same 5 mm grid. Paint the `Shoot cover` attribute to thin or thicken the edge. The two high shoulders in the [earlier study](proofs/shore-before-moss.png) are no longer in the scene.

The [shoreline layout](../../src/lib/shoreline.ts) keeps the 14.4 m Blender camera fixed. On the site the bank is centred at 1.6× the page width. On narrow portrait screens the zoom uses the screen height up to 600 CSS pixels. The same transform places the dry stones, submerged fragments, rake grooves and koi boundary. The koi, loose petals and three garden rocks keep their own scale.

The full strip renders at four pixels per centimetre. The [shore builder](../../scripts/build-shore-variants.cjs) combines the lossless masters into a 9.6 m crop at three pixels per centimetre, including 30 cm of bleed on each side of the widest view. It bakes the [sand fade](../../public/garden/bank-edge.webp) into both exposures and a separate shadow image. The rake reads the displayed colour image’s alpha so it can pass through cast shadows and stop at stones, gravel and moss.

The full-width render retains contact shading between groups. The [web export](../../scripts/blender/pack.py) compares the first visible stone surface against the water level at Z = 0.023 m and the curved pond boundary. Where stones overhang open water, the export extends their sides below the surface. The submerged layer overlaps the fixed tops at the wet rim so ripples keep the two parts connected. Farther out, only the tips of a few stones break the surface. The submerged parts lose contrast with depth. The pond shader applies refraction, moving light and reflections over these fragments before drawing the koi. The [overview](proofs/shore-overview.png) uses the still review surface in Blender.

## Export

From the repository root use Node 24, Blender 5.2 and Python 3.13 with NumPy, Pillow and SciPy. Install the site's locked dependencies with `npm ci`. The default command reads the existing blend, renders the crops, packs the assets, runs the responsive shore builder and checks the output.

```powershell
python -m pip install numpy pillow scipy
python scripts/blender/render.py
```

Pass `--blender "path/to/blender.exe"` to override discovery. The default export leaves the artist file unchanged. Only use `--rebuild` to replace the blend from the generator and CC0 downloads. Save any manual edits separately first. The rebuild reads the current TypeScript shore layout using Node. Temporary files stay in the ignored build directory. Use the packed file to reproduce the delivered placement. A source rebuild regenerates the surface noise and contact layout and can move the pebbles.

- `python scripts/blender/render.py --pack-only --study` temporarily substitutes the grey renders for daylight using the existing render cache. Use `python scripts/blender/render.py --pack-only` to restore colour before building.
- `blender -b design/garden/Harcourt.blend -P scripts/blender/inspect_scene.py` regenerates the close-up and geometry checks. The page proofs are browser captures.
- `blender -b design/garden/Harcourt.blend --python-exit-code 1 -P scripts/blender/check_contacts.py` checks the camera locks, crop bounds and contacts against the bed and lower stones on a 1 cm grid. It reports gaps over 2 mm. Run it after moving stones.
- `python scripts/blender/check.py` verifies day, night and grey coverage, canopy maps, WebP alpha, linear heights, the pebble archive, stone spacing, the submerged tiles, koi clearance and responsive image widths.
- `node --test scripts/check-garden.mjs` exercises the moving koi against the bank on four viewport sizes. It also checks the rake at different speeds and pressures, closed loops, reversals, rock contacts and reset.

## Live interactions

Run `node scripts/build-shore-variants.cjs` after replacing the bank or shallows images. It regenerates the responsive crops and `src/lib/koi-bank.json`. The latter stores the outer edge of the exposed bank and submerged stones at 8 px intervals in the 1440 px layout, relative to the waterline datum. Keep the 1:2 maximum slope and the refraction allowance in sync with the collision checks in `src/lib/koi.ts`. Fish steer away from this edge. A final test covers each animated body, tail and fin before the pond draws the fish.

The rake samples movement in page pixels. Slow passes dig deeper, fast passes skim the surface, and pen pressure adjusts the depth. The seven teeth leave displaced sand on either side of the groove. Each tooth lifts independently where it meets an opaque stone or moss patch. The rake uses the same spacing as the initial hero grooves on each layout. Reset restores the authored height field.

## Cherry blossoms and bark

The Yoshino tab in [the gallery](Proofs.html) shows [a single blossom](proofs/yoshino-detail.webp), [the stems in daylight](proofs/yoshino-stems.webp), [the petals by lantern light](proofs/yoshino-petals.webp) and [the bark with the flowers hidden](proofs/yoshino-bark.webp).

Select `Cherry | limb 00` in the Outliner and press Home over the Shader Editor. The woody limbs share [Cherry | striated wood](../../scripts/blender/cherry_materials.py). Its `Bark` UV follows each fork. **Pores** reads the OpenGL normal in tangent space. **Flakes between ridges** adds fine bump from the height scan. **Relief scale (m)** sets the physical displacement around the scan’s median height. The point attribute `Bark relief` fades that displacement on fine twigs and along the seam under each branch.

Each [Yoshino blossom](../../scripts/blender/blossoms.py) has five individually posed petals drawn from 18 different meshes. The centre has two rings of curved filaments with pollen sacs, a pistil and five sepals around the cup. Four bud shapes show different stages of opening. Select a spur to edit `Cherry | flower stalks`. Its `Stem length` attribute follows the curved stem from the scales at the woody joint to the cup beneath the flower.

Expand `Cherry | blossom` in the Outliner and select a `Cherry | petal` child. Each petal pivots at its base. Its object colour sets the tint and the `Throat blush` custom property blends a pale centre (0) into rose (1). Make the mesh single-user before sculpting a unique edge. In `Somei | rose silk`, the `Petal` UV runs from the throat to the notch. Open the **Petal veins** node group to adjust the pattern that controls pigment, bump and translucency. Frame 2 lights the petals through the back and skims the bark with reflected lantern light. These lights are linked to the bough.

After editing the packed scene, run `python scripts/blender/render.py --cherry` to refresh both crops, their shadows and the light falling on the lantern and arm. To change the original placement in a source rebuild, edit [the limb joints and sprays](../../scripts/blender/cherry.py) in Hero camera centimetres. The placement step checks the flowers and stems against their neighbours in 3D.

Run `python scripts/blender/render.py --cherry-shadows` to update just the daylight falling on the sand, lantern paper and arm. This keeps the current silhouettes, blossoms and night exposures. Each layout has its own [lighting sheet](masters/lantern-lighting.png) for the lantern at rest, on hover and on press. The [phone sheet](masters/lantern-mobile-lighting.png) uses the longer branch and a shade scaled to 15vw under the 47vw bough at 390 × 844. Run `python scripts/blender/check.py` to compare the delivered shadows with the Cycles passes.

The cherry bough and its shadow turn together around a pivot beyond the right edge. Keep them above the two sand beds and below the lantern. The sand blends during the About pan, so placing the bough inside either bed would fade or clip it before it swings out of view.

Below 760 px the site uses a 25 × 29 portrait crop. Run `python scripts/blender/render.py --mobile-cherry` to rebuild the [day](masters/cherry-mobile-day.png), [night](masters/cherry-mobile-night.png) and [shadow](masters/cherry-mobile-shadow.png) passes together with the [paper](masters/lantern-mobile-day.png), [arm](masters/beam-mobile-day.png) and their shadows. The [mobile script](../../scripts/blender/mobile_cherry.py) adds flowering forks around the lantern in a temporary copy of the packed scene. Its coordinates follow the page, with Y increasing down the screen. The desktop artwork and saved Blender file stay unchanged.

At night, the loose blossoms use one shared light map in garden coordinates. Even blue skylight covers the bed and a warm gradient follows the lantern on desktop and phone. The filter multiplies the petal colours after flutter and rake motion, so a petal changes colour as it moves. The browser rebuilds the map on resize and switches the filters off after the fade back to daylight. Edit the tints in `src/components/Blossoms.tsx` and the lamp position in `src/app/globals.css`.
- `npm run build` creates the static site in the out directory.

## Layer contract

[manifest.json](manifest.json) records each centre in page pixels, physical height range in metres, source dimensions, filenames and anchors. PNG masters are under [masters](masters). WebP paths start at the website root. The [pebble archive](pebbles.zip) has a second manifest with pixel offsets within the six group images. An orthographic first-hit map assigns visible fragments to the actual mesh under each pixel. Completely buried stones remain in Blender. The cutouts reconstruct the visible parts of each group. The group shadows remain separate.

The PNG and WebP colours are straight sRGB. Grey, daylight, night and the phone's cool sky pass share one alpha mask. Each shadow has its own enlarged crop and anchor. The lamp-only diffuse pass is exposed four stops down before conversion to a soft screen-blended spill. The collection `Quartz | raised stone edges` contains an editable sand mesh per hero stone. Each mesh meets the flat bed just below Z = 0. Sculpt these meshes directly to adjust how far the sand climbs each scan. A source rebuild regenerates them with `banks.py`.

For each stone, `receivers.py` uses the bank as a Cycles holdout to measure the exposed silhouette. It also renders three aligned exposures of flat quartz, banked quartz, and banked quartz with the stone casting a shadow. `pack.py` isolates the slope lighting in `-relief.webp` and the contact and cast shadow in `-receiver.webp`. Both files contain daylight, lantern and cool-sky tiles stacked vertically. The receiver, relief and spill masks use lossless WebP to preserve the colour and opacity of every sample. Each tile covers twice the width and height of the stone crop with the same centre. The desktop boulder uses the lantern tile, which attenuates the sky less where amber light reaches the raised rim. Its two sheltered companions and the phone layout use the cool-sky tiles. The live sand handles the long shadow cast across the lantern light.

The height atlas is raw 8-bit data. Each vertical 256 × 256 tile represents the full rectangular crop. The order is main, companion and pebble. The Cycles Position pass records the highest visible surface after stone and moss displacement in a temporary 32-bit float EXR. The encoded value is round(255 × height / crop width). Collision coverage comes from the full-size image alpha. If crop sizes change, update the corresponding aspect ratios in the garden layout. The packed scene stores the export bounds as the scene property `web_layers`. Keep edits inside these bounds or adjust the bounds and matching page placements.

## Sources

The [Poly Haven](https://polyhaven.com/license) and [ambientCG](https://docs.ambientcg.com/license/) assets are CC0.

- [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) by Kless Gyzen supplies the meshes, stone colour, lichen distribution and 8K tangent normal.
- [Rock 050](https://ambientcg.com/view?id=Rock050) and [Moss 001](https://ambientcg.com/view?id=Moss001) by Lennart Demes supply separate colour, roughness, OpenGL normal and 16-bit displacement maps for the mineral grain and moss. The [source script](../../scripts/blender/source.py) extracts the recessed areas of Rock 050’s ambient occlusion map for the fissure mask.
- [Sand 02](https://polyhaven.com/a/sand_02) by Charlotte Baglioni supplies the quartz grain, normals and ambient occlusion.
- [Sakura Bark](https://polyhaven.com/a/sakura_bark) by Charlotte Baglioni supplies the colour, roughness, OpenGL normal and 16-bit EXR height scan for the wood.
- [Rosewood Veneer 02](https://polyhaven.com/a/rosewood_veneer_02) by Jenelle van Heerden supplies the arm's colour, roughness and normal maps.
- [Studio Garden](https://polyhaven.com/a/studio_garden) by Sergej Majboroda supplies the foliage for the daylight maps. The colour layers use the same world as the locked cameras.

The paper, ribs, brass fittings, carved support, bloom geometry, petal pigment, shoreline moss mats and fibres are procedural. The repository's earlier stone renderer records the original scan indices and angles. Running that legacy renderer will overwrite the new stone outputs.
