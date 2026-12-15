# Personal website

The portfolio opens in a zen garden you rake by moving the cursor. Click
Stephen Harcourt or the up arrow, or scroll up from the top of the garden,
to visit `/about`. Scroll down at the end of the bio to return. Changing
direction during the pan reverses it. Edit the bio in the `site.about`
array in `src/content/site.ts`.

The garden ends in a curved shoreline over a koi pond. Both scroll with the
page. The projects sit on foggy glass
cards from [liquid-glass-react](https://github.com/rdev/liquid-glass-react)
(refraction shows in Chromium; Safari and Firefox get the frost only).
Next.js 16 and Tailwind CSS; the scene is canvas plus one WebGL shader.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

To edit project text, run `npm run edit:projects` and open the local URL printed
in the terminal. The editor includes every project's name, summary, full
descriptions, technologies, links, screenshot descriptions and album captions.
Click **Save all projects** to write `src/content/projects.json`. Run the site
with `npm run dev` to see changes locally; rebuild and deploy to publish them.
The editor runs only on your computer and is not included in the published site.

You can also edit `src/content/projects.json` directly. Site identity and image
imports live in `src/content/site.ts`. The scene lives in `src/lib/`:
`sand.ts` (height-map sand and mossy stones), `garden.ts` (hover raking),
`koi.ts` (fish), `pond.ts` (caustics shader and render loop).
