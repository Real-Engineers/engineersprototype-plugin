# The page: UI and interaction design

`assets/shell.html` (layout and styling) and `assets/engine.js` (behaviour) implement everything described here. Read this when you change the look, add a control, or need to rebuild the experience in another framework. If you are only making a manual, you do not need to touch either file.

## Shared assembly requirements

Apply these requirements to every build, lab setting, workbench and MCP guide.

1. Use the integrated manual engine in `assets/engine.js`, served as `/demo/engine.js` on the website. Use its detailed custom geometry for components and external modules. Match checked hole positions, lead spacing, values, pin order and polarity. Keep electrical checks separate from visual review.
2. Use sRGB output, ACES filmic tone mapping, tuned materials, dynamic and contact shadows, and adaptive rendering quality. On slower GPUs keep contact shading, reduce pixel ratio and simplify materials. Avoid idle GPU draws.
3. Supply structured project steps. Group like placements and related connections by task. Include quantities, pin locations, inspection points and a final safety check. Preserve holds. Generate detailed SVG drawings for each step, including the correct face, and keep the instructions usable without WebGL.
4. Animate placement, focus the camera automatically, highlight active geometry and label the new parts. Cancel pending motion on step changes and settle immediately for reduced motion. Use OrbitControls for rotation, zoom, pan and pinch. Click or tap a part or lead to inspect it.
5. Check the overview, every step, backward jumps, inspection, fit, touch gestures, SVG fallback and reduced motion at phone and desktop widths. Verify all active elements fit in frame. Include off-board hardware in the overview and final check.

For breadboards in EngineersPrototype, start with the checked project and use `website/src/breadboard-plan.js` and `verify-breadboard.mjs`. Verify that A–E and F–J form separate strips in each column. Check rail breaks and every external connection. Use `breadboard-steps.js` to group the unchanged contact plan. Keep indices aligned with models, jumpers, direct links and external leads. Use `breadboard-drawing.js` for the SVGs and `scripts/breadboard-view.js` to mount the adapter. Show connected strips and end with an unpowered inspection. Never add solder steps to a breadboard. Run the repository’s assembly guide checks before delivery.

### Catalogue parts and builds

For catalogue builds, keep the board selector and Parts shortcut visible. Resolve inspector links from the board-specific inventory and the project reference.

In the EngineersPrototype repository, the browser draws the part cards from a content-hashed parts index (`website/src/catalogue-index.js`, `website/src/scripts/part-card.js`), 48 at a time and one card per part family. The build writes the first 24 of the unfiltered view into the listing with the same card template, so they show before the index arrives. Category group chips, the active group's category chips and popover facet menus filter them. Add a new part category to `website/src/catalogue-categories.js`, or the build fails. Viewer pages are directory URLs such as `/parts/<id>/` and `/builds/<slug>/breadboard/`. `/catalogue/all/` is the plain list of every record.

A standalone part uses the shared engine viewport and an orthographic camera. Include the leads in the camera frame. Show dimensions only for documented measurements. Map each selectable pin to its one-based position in the record, highlight the corresponding geometry, and provide a zoomable SVG fallback. A single component needs no assembly steps. Preserve separate guides for assembled adapters.

An imported CAD model uses the same engine and studio as the footprint. Convert the source geometry for web delivery and align it to the footprint datum before shipping. Open a validated body in Component view and offer Footprint and Drawing as separate views. Render the card cover through the same engine. Preserve the catalogue ID and cite the model and license separately from the mechanical and electrical specifications.

Run the checks in `docs/brand/ASSEMBLY-GUIDES.md` for both board types, part drawings, picking, pin focus and reduced motion. Use `website/scripts/check-dimensions.mjs` to check pin coverage for every generated model.

### Component covers

These rules apply to every new or regenerated catalogue component preview.

**One renderer.** Draw the body through `CBMEngine.createViewport` with the shared studio, at high quality. The catalogue grid shows a static image captured from that viewport. A part card shows a thumbnail that the website build scales down from that image (`website/src/card-images.js`), never a new drawing. The part page loads the interactive Three.js view. A simple renderer is prohibited, including as a fallback for missing geometry, a failed generation or a time-consuming batch. This covers a second Three.js or canvas renderer, the low-quality mode used to capture covers, a plain extruded outline in place of a body, and the SVG dimension drawing used as a cover. If a body cannot be built or its callouts cannot be placed, fail and report the record.

**Body.** Show leads, contacts, markings and connector details where the source supports them. Label approximate bodies, lead forms and heights as illustrative on the part page.

**Callouts.** Draw dimension lines with arrowheads and extension lines on the teal card, with `mm` at the top left. Keep the top right clear for the bookmark button. Attach each callout to the documented envelope on the footprint datum, so leads and tabs never change a value. A body raised on its leads, such as an axial part, attaches its length and width callouts at the height of its axis (`userData.dimensionAxisY`) so their extension lines reach it. That height only positions the lines and is never published. A part drawn as one housing per pole, such as wire solder points and Dinkle terminal blocks, records the size of one housing: attach those callouts to the end pole nearest the camera, never to a middle pole, where they read as the pole spacing. Keep labels, dimension lines and arrowheads off the rendered model, and open them toward the viewer where possible. Where two edges would serve, take the one whose extension lines cross less of the model.

**Evidence.** Show a measurement only when the pinned record documents it: body length, width and height, diameter, pin pitch or row spacing. Choose what applies to the package. Leave unknown values off. Never infer height or pitch from a footprint, pad positions or a model's bounding box. A CAD envelope includes contacts, so it is not a body dimension. Round labels to 0.01 mm. They must agree with the dimension drawing and the MCP dimension response.

**Sharing.** Records may share one cover when they build the same geometry and display the same measurements. The capture asserts both, and the check repeats both for every record that shows a listed cover.

**Not blank.** The component itself must fill part of its body box. The card ground, the contact shadow and the callouts do not count.

**Fallback.** The dimension drawing stays available when WebGL is unavailable or for reading offline. Identify it as a drawing wherever it appears. Records whose card still shows the annotated SVG drawing keep it until they move to an engine cover. Do not add more. Starter parts P57–P63 have engine covers from `website/scripts/capture-starter-covers.mjs`, which draws the part-page body through the same pipeline and records it in `website/public/catalogue/starter/covers.json`. Run it with `--check` after a change to the engine, the studio, the callouts or `part-geometry.js`. To add a starter part, extend `starterCover` in `website/src/catalogue-assets.js` and capture again.

In the EngineersPrototype repository, `website/src/cover-measurements.js` chooses the measurements, `website/src/scripts/cover-callouts.js` places them and `website/public/catalogue/solid/covers.json` records each capture with a digest of the built body or CAD model and hashes of the engine, Three.js, studio, callout and drawing code. `website/scripts/cover-draw.mjs` holds the drawing code: camera, framing, card composition and encoding, so keep all of it there. The check fails when any of these no longer matches, and when the built site serves a different cover, preview or viewer, including a second renderer in an imported module or an inline script. Recapture and rebuild before running it. A cover that fails to recapture loses its entry. The check also fails when a part differs from its [verified size](../library/verified-dimensions.md). It lists, without failing, unverified records whose body size differs from the size in their footprint name.

To review covers without publishing, add `--preview=<dir>` to the capture, with the equals sign. Without it the capture publishes over the covers, and it stops on any option it does not know.

```sh
node website/scripts/build-demo.mjs
node website/scripts/capture-package-models.mjs --components
npm --prefix services/mcp run build
npm --prefix website run build
node website/scripts/check-component-covers.mjs
```

The remaining sections describe the perfboard shell. Flip and solder-side actions apply only to perfboard.

## Contents

1. What the reader does
2. Layout
3. The 3D stage
4. The instruction sheet
5. Step navigation
6. How a step change plays
7. Visual design and tokens
8. Accessibility and resilience
9. Performance budget
10. Things that were tried and rejected

## 1. What the reader does

The reader is building a circuit with their hands full, usually looking at a phone propped on the bench. They need to: see what this step adds and exactly where; check a detail up close; go back two steps; look at the underside. Every design decision serves those four.

## 2. Layout

```
phone (portrait)                     desktop (900 px and wider)
┌────────────────────────┐           ┌───────────────────────┬──────────────┐
│ brand        Top Flip… │           │ brand      Top Flip…  │ 3  PLACE·3/17│
│                        │           │                       │ Title        │
│      3D stage          │  54%      │      3D stage         │ text         │
│   (labels float here)  │           │                       │ parts box    │
│                        │           │                       │ tip          │
├────────────────────────┤           │                       │ tables       │
│ 3  PLACE PARTS · 3/17  │           │                       ├──────────────┤
│ Title                  │  scrolls  │                       │ ‹ 1 2 3 … ›  │
│ text, parts box, tip…  │           └───────────────────────┴──────────────┘
├────────────────────────┤
│ ‹  ★ 1 2 [3] 4 5 …  Next ›│ pinned
└────────────────────────┘
```

- The stage keeps a **fixed share of the height** on phones (54%). If it resized with the amount of text, the model would jump on every step.
- The instruction sheet scrolls inside its own area. The page body never scrolls, so a drag on the stage can never scroll the page.
- The step strip and Previous/Next are pinned at the bottom, within thumb reach.
- At 900 px and wider the sheet becomes a 420 px column on the right.

## 3. The 3D stage

**Camera gestures** (OrbitControls): one-finger drag or left-drag rotates; pinch or wheel zooms; two-finger drag or right-drag pans. Damping is on. The camera may go below the board, so the underside can be inspected by rotating as well as by flipping.

**Tap to inspect.** A tap (under 7 px of movement and under 450 ms) on any part, wire, rail or module opens a small card: name and value, the holes it uses, and one or two sentences on what it does. The camera target glides to the tapped point, so the next rotate or zoom is centred on it: this is the "pin the view to a part" behaviour. Tapping empty space closes the card. Drags never open it.

**Buttons, top right**

| Button | Does |
|---|---|
| Top | Looks straight down, keeping the current target and distance |
| Flip | Turns the board over (toggle). Solder steps start flipped |
| Fit | Re-frames the current step |
| Labels | Shows or hides the floating part labels (toggle) |

**Labels.** Each part added in the current step gets a small tag with its reference (R7, LED_G) floating above it, with a thin stem. Labels are HTML positioned over the canvas, so text stays sharp at any zoom. When neighbours would overlap, later ones are pushed upward and their stems lengthen. Only the current step's parts are labelled; everything else is reachable by tap.

**Board markings.** Row letters and column numbers are printed in the board margins on both faces. Faint coloured lines on the top face show where rails run underneath, so the builder can pencil them in.

**A hint** ("Drag to rotate · pinch to zoom · two fingers to pan · tap a part to inspect") shows at the bottom of the stage and fades after 8 seconds or on first interaction.

## 4. The instruction sheet

Top to bottom:

1. **Step numeral** in a solid accent block, beside the **phase line** ("PLACE PARTS · STEP 3 OF 17") and the **title**.
2. **Text**: one to three short paragraphs. Holes appear as monospace chips.
3. **Parts box**: a bordered box listing what this step uses, each with a small rendered thumbnail, a quantity and a name ("6× 220 Ω resistor (red-red-brown)"). This is the brick-booklet call-out. Solder work shows as counts ("27× solder bridges"); wires show total length.
4. **Tip**: one line with an accent bar.
5. **Tables**, collapsible: wire list (colour dot, from, via, to, cut length), folded leads, jumper list, and any custom table such as a pin map.

Thumbnails are rendered once at load from the same 3D models, so they always match what is on the board.

## 5. Step navigation

- **Strip**: one small button per step, numbered, scrollable sideways, with the current one filled in the accent colour and scrolled to centre. A coloured bottom edge shows the phase (accent for placing, grey for soldering, green for finishing). The cover is a star. Any step is one tap away.
- **Previous / Next** buttons at the ends. Next reads "Start" on the cover.
- **Left and right arrow keys** step back and forward.
- **The current step is remembered** in the browser (per project `id`), so a reader who reloads mid-build lands where they were. This is a convenience only; the page works without storage.
- Jumping to step N shows the board exactly as it should look after step N: everything from steps 1…N, nothing later.

## 6. How a step change plays

1. Parts from later steps disappear; parts up to this step appear.
2. This step's new parts **drop in from above**, staggered by 70 ms each (solder work rises from below instead).
3. The new parts **glow** in the accent colour, pulsing gently for about four seconds, then hold a faint tint.
4. The camera **glides** (about 0.9 s, eased) to frame the new parts, from a three-quarter view above.
5. If the step is a solder step, the board **turns over** about its long axis, lifting slightly as it turns.
6. Labels attach to the new parts.

With `prefers-reduced-motion`, all of this happens instantly.

The cover shows everything finished, from a wider angle, in whatever state the last step's effects define (lever closed, LEDs lit, display text).

## 7. Visual design and tokens

The look is an instruction booklet: a cool paper-grey stage, white sheet, near-black ink, and one strong safety-yellow accent that always means "this step". Condensed display type for numerals and titles; a plain sans for text; monospace for hole names and tables.

CSS custom properties at the top of `shell.html`, with a dark set for dark mode:

| Token | Role |
|---|---|
| `--bg`, `--bg2` | Stage background gradient; also panel insets |
| `--paper` | Sheet, cards, buttons |
| `--ink`, `--muted`, `--line` | Text, secondary text, hairlines |
| `--accent`, `--accent-ink` | The current step: numeral block, labels, strip highlight, tip bar. Text on the accent |
| `--key` | Hole names in the inspect card, focus rings |
| `--solder`, `--finish` | Phase colours for solder and finish steps |
| `--disp`, `--body`, `--mono` | Font stacks |

To restyle: set `meta.theme` in the project for a few tokens, or copy `shell.html` and build with `--shell`. Keep these invariants: one accent colour that means "current step" in both the sheet and the 3D highlight (the engine's highlight colour is amber; change `hlMat` if the accent moves far from it); hole names in monospace; phase colours distinct from the accent; contrast that survives a sunlit phone.

3D materials are chosen to read like the real parts at a glance: brown phenolic or green FR4 board, tan resistors with correct colour bands, translucent LEDs that actually glow when lit, black sockets with brass contacts, silver leads, grey solder. Shadows are on; lighting is one key light, a cool fill and a weak light from below so the underside is never black.

## 8. Accessibility and resilience

- All controls are real buttons with visible focus rings; toggles carry `aria-pressed`; the current step has `aria-current="step"`; strip buttons have full labels ("step 6: PASS and FAIL LEDs").
- Everything needed to build is in the text and tables. Readers with WebGL off get the SVG for the selected step alongside the instructions.
- Reduced motion is respected. Dark mode is supported.
- The page is one self-contained HTML file. Only three.js and the fonts load from outside (public CDNs); `--inline-three` removes the first dependency, and the fonts fall back to system faces.

## 9. Performance budget

Target: smooth on a mid-range phone.

- **Render on demand.** The loop draws only when something changed (camera moved, animation running). An idle page uses no GPU.
- **Merge by material.** Each part builds its shapes through the batcher `B`, which merges everything sharing a material into one mesh. Solder joints are one instanced mesh. The example build's cover, with the Uno, LCD and 22 jumpers, renders in about 200 draw calls and 75k triangles.
- Pixel ratio is capped at 2. Shadow map is 2048². Textures are drawn once to canvases.
- When adding parts, reuse materials from `ctx.M` and keep cylinders to 8–24 segments.

## 10. Things that were tried and rejected

- **Labels on every part at once**: unreadable. Label the current step only; tap for the rest.
- **Sprites or 3D text for labels**: blurry and they scale with zoom. HTML overlays stay crisp.
- **A stage that grows and shrinks with the text**: the model jumps on every step.
- **Hole names without a dash** (A3, D13): collide with microcontroller pin names.
- **Strong emissive highlight**: washes out colour bands and markings, which are the things the builder needs to see. Keep the tint faint after the initial pulse.
- **Auto-rotating or idle animation**: wastes battery and moves the thing the reader is trying to study.
- **Free camera with no step framing**: readers get lost. Every step change re-frames; Fit brings it back.
