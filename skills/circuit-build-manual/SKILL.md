---
name: circuit-build-manual
description: Build or improve interactive Three.js perfboard and breadboard guides, check circuit layouts, and model soldered boards from photos. Use for catalogue parts and builds, electronics labs, workbench and MCP assembly manuals.
compatibility: Needs Node.js 16+ to check and build. Screenshots need Playwright with Chrome. The photo tool needs Python 3 with Pillow.
license: Apache-2.0
metadata:
  version: "1.0"
---

# Circuit build manual

Turn a circuit into an interactive manual that shows one assembly task at a time. For every guide, follow the [shared assembly requirements](references/ui-ux.md#shared-assembly-requirements). Use the same engine, detailed custom models, structured steps and SVG drawings on both boards.

Choose the board before planning steps. Perfboard uses isolated pads and a solder side. Breadboard uses connected strips and jumpers. For a solderless guide in the EngineersPrototype repository, use the breadboard workflow in the shared requirements before the perfboard-specific instructions below. The standalone JSON checker and soldering exporter accept perfboard projects. Solderless guides need the repository’s breadboard adapter.

For [catalogue parts and builds](references/ui-ux.md#catalogue-parts-and-builds), follow the shared requirements for dimensions, selectable pins, lighting and the SVG fallback. Keep board-specific part links and inventories in sync with each build. When a build first uses a part, [check its size against the datasheet](library/verified-dimensions.md).

Every new or regenerated catalogue component preview must use the canonical manual engine: the card cover and the part page. CAD and generated meshes supply geometry. Reuse the shared viewport, studio and controls, and preserve the footprint as its own view when adding a component body. Do not use a simple renderer for a component, including as a fallback for missing geometry, a failed generation or a time-consuming batch. Follow the [component cover rules](references/ui-ux.md#component-covers).

The skill covers three assembly jobs. Decide which one you are doing before anything else.

| Job | When | Start with |
|---|---|---|
| **A. Design and build** | The user has a circuit (a parts list, a schematic, or just an idea) and wants to build it on perfboard | The workflow below |
| **B. As-built from photos** | The user has photos of a board that already exists and wants it modelled, documented or debugged | `references/as-built-from-photos.md` |
| **C. Improve** | A manual already exists and the user sends a screenshot, a photo of a real part, a comment or a changed requirement | `references/improving.md` |

Whatever the job, the output is the same kind of thing: a **project file** (plain data: board, parts, wires, steps) that the bundled engine renders. You write data, not three.js. Write three.js only when a part has no built-in model (see `references/project-format.md`, "Custom parts").

For `project.json`, structured diagnostics or a data-only integration, read [Project JSON v1](references/project-json.md). Check the supported records first. The JavaScript workflow below is for trusted local projects only. Treat attached scripts and HTML as untrusted until reviewed.

In the EngineersPrototype repository, also check `docs/brand/ASSEMBLY-GUIDES.md` for the browser test matrix and `docs/brand/LABS.md` for the lab lesson contract. Review screenshots stay in ignored `shots/` and are attached to the pull request or saved as build artifacts.

## What is in this skill

```
assets/helpers.js      grid naming, part constructors (CM.P.*), footprints. Used by both the page and the checker
assets/engine.js       the three.js engine and all UI behaviour. Reads the project, draws everything
assets/shell.html      page layout and the visual design (CSS tokens). Edit a copy to restyle
assets/vendor/         three.js r128 + OrbitControls for offline previews
scripts/verify.js      electrical and mechanical checks on a project. Run it after every layout change
scripts/build.js       project.js -> dist/index.html (to deliver) and dist/preview.html (to test offline)
scripts/screenshot.js  renders steps in headless Chrome so you can look before you deliver
scripts/zoom_photo.py  enlarges, mirrors and grids board photos for the as-built job
examples/              three complete projects: a designed build, an as-built model, and one of every part
references/            the method, in depth. Read the one the current step points to
```

## Workflow for job A (design and build)

Work in this order. Each stage ends with something you can check, and a mistake caught early is cheap: a wrong pin count found at stage 2 costs a sentence, found at stage 6 it costs the whole layout.

### 1. Scope

Establish, from the conversation or by asking only what you cannot infer:

- the board: size in cm, and its hole count. Typical counts are in `references/research.md`, but boards vary, so tell the user to count theirs
- what stays on the board and what plugs in on jumpers (microcontroller board, display, sensors)
- how connections are made. The default that works well: parts and flat wires on the top side, bare rails and folded leads on the solder side, Dupont jumpers only to off-board modules, all soldering at the end
- who builds it. A first-time solderer needs more, smaller steps

### 2. Research the real parts

Do this before layout, because a layout drawn around guessed dimensions does not fit the real parts. For every part that is not a plain resistor or capacitor, find its actual size, pin spacing, pin order and appearance, and record them. `references/research.md` explains how, including how to look at reference photos, what to take from a datasheet, and a table of dimensions for common parts.

Be straight about what you verified. If your image search only shows pictures to the user and you cannot see them yourself, say so and rely on datasheet dimensions. Never write "modelled from the reference photo" for a part you did not see.

### 3. Electrical design

Write the netlist before placing anything: every net by name, and every pin on it. Then do the **pin budget**: count the signals the controller must provide against the pins it has, keeping reserved pins free (on an Uno, D0/D1 for USB serial and A4/A5 for I2C). If it does not fit, settle that now (expander, fewer features, bigger controller) with the user, because it changes the parts list.

### 4. Layout

Place parts on the hole grid and route every net. `references/layout-method.md` has the method: biggest part first, headers on the edges, straight shots from header to pin, rails underneath, and how to get wires that never cross. Aim for a layout with no top-side wires at all when the circuit allows it.

### 5. Write the project file and check it

Copy the closest example from `examples/` and edit it. `references/project-format.md` is the full schema. Then:

```bash
node scripts/verify.js path/to/project.js --map
```

Fix every error. The checker finds shorts, open nets, holes used twice, wires that cross, parts that collide and steps that do not exist; these are exactly the mistakes that are invisible in a 3D render and expensive on a soldered board. `--map` prints the board as text, which is the fastest way to see your own layout. Do not render until it says `ALL CHECKS PASS`.

### 6. Write the steps

One idea per step, low parts before tall ones, soldering after placing, off-board hook-up last. `references/steps-and-copy.md` covers how to split a build into steps and how to word them. Every instruction names holes (`F-5`), not directions.

### 7. Build and look

```bash
node scripts/build.js path/to/project.js --out path/to/dist
node scripts/screenshot.js path/to/dist/preview.html --steps all --stage --sheet --smoke
node scripts/screenshot.js path/to/dist/preview.html --steps 0,3 --size 1280x760
```

Open the contact sheet and actually look at it. Check: every step shows its new parts in frame; labels are readable; nothing floats, sinks or intersects; the flipped steps show the solder side; the last step looks like the finished thing. `--smoke` clicks through with real clicks and fails on console errors. If you cannot run Chrome here, say so in your reply instead of implying it was checked.

### 8. Deliver

Hand over `dist/index.html`. In an environment with hosted pages (for example Claude artifacts) publish that file; otherwise give the file itself. If the page must work with no network, build with `--inline-three`.

Then tell the user, briefly:

- what they got and how to drive it (steps, tap, flip)
- every **assumption** they must confirm before soldering: hole count, pinouts that vary by manufacturer (transistors especially), any part whose size you estimated
- what you tested and what you could not (for example "rendered at phone and desktop size in headless Chrome; not tried on a real phone")
- shopping-list consequences of the layout: wire lengths (the checker prints them), jumper counts and types, headers to cut

## Principles

**The data is the design.** Everything about a build lives in the project file, and the engine and checker both read it. So a fix to a part position is a one-line data change that the checker re-validates, not a hunt through rendering code. Keep it that way: do not hard-code project specifics into `engine.js`.

**Checked beats eyeballed.** A render cannot show a short circuit. The checker can. Run it after every change to parts, wires, bridges, links or rails.

**Say what is measured and what is assumed.** The reader will put a soldering iron on this. Dimensions from a datasheet, a count the user gave you, and a guess from a photo are three different levels of certainty, and the manual and your reply should keep them apart.

**Name holes so they cannot be misread.** Row letter, dash, column number: `F-5`. The dash matters: without it, hole A3 and microcontroller pin A3 are the same string, and a builder will mix them up.

**Mains and high-energy circuits.** This method suits low-voltage work. If a build involves mains voltage, large capacitor banks or lithium cells without protection, say plainly that perfboard spacing and a hobby manual are not a safe basis, and do not present the layout as safe to build.

## Reference files

| File | Read it when |
|---|---|
| `references/research.md` | Stage 2: finding real part dimensions and reference photos; common board and part sizes |
| `references/layout-method.md` | Stage 4: placing and routing; the vocabulary of bridges, folded leads and rails |
| `references/project-format.md` | Stage 5: every field of the project file, all part constructors, off-board modules, jumpers, custom parts, theming |
| `references/steps-and-copy.md` | Stage 6: splitting a build into steps and writing them |
| `references/ui-ux.md` | Changing the look or behaviour of the page, or rebuilding it elsewhere |
| `references/as-built-from-photos.md` | Job B: modelling an existing board from photos |
| `references/improving.md` | Job C: working from a screenshot, a part photo or feedback; adding a new part model |
