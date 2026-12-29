# Job C: improving an existing manual

The user already has a manual (or an as-built model) and sends something that should change it: a screenshot of the page with a complaint, a photo of a real part that looks different from the model, a photo of their progress, a comment, or a changed requirement. This file covers how to turn each kind of input into the smallest correct change.

## First: find the project file and reproduce the view

Work from the project file (`project.js`), not from the built HTML. If only the HTML exists, the project is embedded in it: it is the inline `<script>` block that defines `buildProject()`, between the helpers and the engine. Copy it out to `project.js` and continue from there.

Before changing anything, run the checker and render the step in question so you have a "before":

```bash
node scripts/verify.js project.js --map
node scripts/build.js project.js --out dist
node scripts/screenshot.js dist/preview.html --steps 6 --stage --out shots/before
```

## Reading what the user sent

| Input | What it tells you | What to work out |
|---|---|---|
| **Screenshot of the manual** | The step number is in the numeral block and strip; labels show which parts are new; the Flip button state shows which side | Which step, which part, and what the user means is wrong: position, orientation, appearance, text, or framing |
| **Photo of a real part** | Its true shape, colour, markings, pin count, proportions | Whether the model's type, dimensions or colours are wrong, or the wrong part was assumed |
| **Photo of the user's board in progress** | Where parts actually went | Whether the build matches the manual. If it differs, ask whether to follow the board (update the manual) or the manual (they move the part) |
| **Text comment** | A symptom | The step and part it refers to. Ask one question if you cannot tell |
| **Changed requirement** | New board size, a different part, a feature added or removed | How far back in the workflow it reaches (see below) |

Look closely before deciding. Zoom into photos with `scripts/zoom_photo.py`. Say what you see in a sentence ("the buzzer in your photo has its pins 5 holes apart, the model assumes 3") before proposing the fix, so the user can correct your reading.

## Choosing the smallest change

Work down this list and stop at the first level that fixes it.

1. **Text only**: a wrong hole name, unclear wording, a missing tip. Edit `say`, `tip` or `info`.
2. **Framing or effects**: the step does not show its parts well. Add a `view` to the step, or fix `fx`.
3. **Part options**: wrong colour, size or value. Change the constructor fields (`color`, `size`, `dia`, `height`, `value`, `body`, `cap`).
4. **Part position or orientation**: change the holes. For orientation: swap the pin order of a two-lead part; reverse the pin list of a TO-92; change `dir` of a socket; `vertical` on a switch. Then fix the bridges, links and rails that depended on the old holes.
5. **Different part type**: the real part has another footprint (a 5-pin relay instead of a buzzer). Research it (`research.md`), then use another built-in type or write a custom part.
6. **Model looks wrong for a part type that is otherwise right**: write a custom part in the project (`project-format.md`, section 11). Only change the built-in model in `engine.js` if the built-in is wrong for everyone, and then check the part zoo before and after.
7. **Layout change**: a new board size or a part that no longer fits means going back to placement (`layout-method.md`). Keep the step ids so the reader's saved position still means something.
8. **Electrical change**: go back to the netlist and pin budget first.

After any change at level 4 or deeper, **run the checker again**. Moving one lead routinely opens a net or drops a rail onto a foreign pad.

## Updating a part model from a photo

When the user's real part differs from the model:

1. List the visible differences: outline, proportions, colour, markings, pin positions.
2. Get the numbers. Count pins and estimate spacing against something of known size in the photo (hole pitch is 2.54 mm; a DIP chip is 7.62 mm between rows). Prefer a datasheet if the part can be identified from its markings.
3. Decide: options on a built-in type, or a custom part.
4. Make the change, and update the footprint if the size changed, so collisions are checked against the real outline.
5. Render the part and put it beside the photo. Match outline and colour first, then the one or two markings that tell the builder which way round it goes. Stop there: screws, mould lines and text nobody reads do not help anyone solder.
6. Tell the user what you matched and what you left out.

## Checking that the fix did not break something else

```bash
node scripts/verify.js project.js
node scripts/build.js project.js --out dist
node scripts/screenshot.js dist/preview.html --steps 6 --stage --out shots/after      # the same step as the "before"
node scripts/screenshot.js dist/preview.html --steps all --stage --sheet --smoke      # everything, quickly
```

Compare before and after for the step you changed, then scan the contact sheet for collateral damage: a label now covering a neighbour, a part that moved out of frame, a later step that referred to the old hole in its text. Search the step text for the old hole names.

If you changed `engine.js`, `helpers.js` or `shell.html`, also rebuild and look at all three examples; they exist as the regression set:

```bash
for p in ic-tester-5x7 as-built-7x9 part-zoo; do
  node scripts/verify.js examples/$p/project.js && node scripts/build.js examples/$p/project.js --out /tmp/cbm/$p \
    && node scripts/screenshot.js /tmp/cbm/$p/preview.html --steps all --stage --sheet --smoke --out /tmp/cbm/$p/shots
done
```

## Replying

Lead with what changed, in the reader's terms ("The buzzer now sits 5 holes wide and its + pin is at `G-22`"). Then anything the user must redo on the real board, any knock-on changes (a wire got longer, a jumper moved), and what you could not confirm from the photo. If the manual is published somewhere, update it in place so their link keeps working.

## Extending the engine

Add to the engine only what every project could use.

- **A new built-in part type** needs four things: a constructor in `helpers.js` (`CM.P.name`), a footprint case in `CM.footprint`, a builder in `engine.js` registered in `BUILD`, and an entry in `TYPE` (title, name, thumbnail key, label height). Add it to `examples/part-zoo` and to the table in `project-format.md`.
- **A new off-board module** is a function in `EXTRA` that returns `{ obj, pin(name), label, title, name, y }`. `pin` must return the world position of the socket and the direction a plug leaves in.
- **A new board style** is an entry in `BOARD_STYLES`.
- Keep project specifics out. If a change mentions a particular chip, pin or product, it belongs in a project file.
