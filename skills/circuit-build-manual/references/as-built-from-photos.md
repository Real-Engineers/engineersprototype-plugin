# Job B: modelling an existing board from photos

The user has a board that someone already soldered and wants a 3D model of it: to document it, to hand it to a teammate, or to find out why it does not work. You have photos, not a schematic. The output is a project in `mode: 'asbuilt'`; `examples/as-built-7x9/project.js` is a complete one.

The difference from a designed build is certainty. You are reading positions off a perspective photo and inferring wiring from blobs of solder. The model must be useful **and** honest about that.

For data-only projects, follow the [as-built JSON guide](project-json.md#document-an-existing-board) and [worked tester](../examples/as-built-7x9/project.json). The MCP tool `prepare_photo` reads an authenticated attachment. Start with the overview, then use overlapping tiles and a crop to inspect small details. Supply grid corners in the overview's pixel coordinates after rotation and mirroring. The local Python helper below can process images without a server.

## What to ask for

- One photo straight down on the **top** side and one straight down on the **solder** side, in good light, as large as they can send. Phone photos forwarded through chat apps are often shrunk to a few hundred pixels: ask for the original file if small parts or colour bands matter.
- For anything you cannot resolve: a close-up of that area, or a simple answer ("which pin of the 2-pin header has the yellow wire?").
- The parts list or receipt if there is one. It turns "a black three-legged part" into "2N7000".

## Procedure

### 1. Enlarge the photos

```bash
python3 scripts/zoom_photo.py top.jpg --grid 2x2 --out crops
python3 scripts/zoom_photo.py bottom.jpg --mirror --grid 2x2 --out crops       # try this first
python3 scripts/zoom_photo.py bottom.jpg --rotate 180 --mirror --out crops     # or this, see below
```

Then look at every tile. Do not work from the whole photo alone: at full-frame size a resistor is a smudge.

### 2. Get the underside into top-view coordinates

A photo of the solder side is mirrored relative to the top. Depending on whether the board was flipped left-to-right or top-to-bottom for the photo, it may also be upside down. Find a landmark visible in both photos (a socket that overhangs the edge, a corner header, an odd mounting hole) and choose `--mirror` with or without `--rotate 180` so that the landmark sits where it does in the top photo. From then on, everything you read from the underside is already in top-view coordinates.

Get this wrong and every wire lands on the wrong side of the board, so check it against a second landmark.

### 3. Establish the grid

Count holes along one row and one column in the top photo: that is `cols` and `rows`. Check the count against the typical sizes in `references/research.md`. To read positions reliably, draw the grid on the photo:

```bash
python3 scripts/zoom_photo.py top.jpg --out crops          # writes top-whole.png; read the four corner-hole pixel positions from it
python3 scripts/zoom_photo.py top.jpg --grid-overlay 31x26 --corners x1,y1,x2,y2,x3,y3,x4,y4 --out crops
```

The corners are the four corner **holes** (top-left, top-right, bottom-right, bottom-left), in pixels of the `-whole.png` image. If the circles drift off the holes, nudge the corners and rerun. Photos taken at an angle will not fit perfectly; fit the area you are reading.

### 4. Inventory the top side

List every part with its type, its hole positions and its orientation. Work in an order that corrects itself: the largest part first, then parts whose position is fixed relative to it (a resistor in the row of each socket pin), then the rest relative to those. Count rows from a known reference rather than estimating distances.

Note what you can and cannot read: LED colours yes; resistor bands usually not at chat-app resolution; which way a transistor faces sometimes.

### 5. Trace the underside

For each insulated wire: where it starts, where it ends, roughly how it runs. For bare wire and folded leads: follow them as far as you can see. Record each as an entry in `under` with `pts` in top-view grid units (decimals are fine) and a `note` saying what it appears to connect.

### 6. Infer the nets, and grade your confidence

Combine what the wires touch with what the circuit must be. A wire from a header pin to the corner pin of a 14-pin logic socket is almost certainly power. Two resistors joined at one header pin feeding a transistor are a gate resistor and a pull-down. Write each inference into the part `info` and wire `note` with the right verb:

| How sure | How to write it |
|---|---|
| You can see it | "W3 runs from the corner joint to the bottom-left socket pin." |
| It follows from what you see | "That pin is chip pin 14, so W1–W3 carry +5V." |
| It is your best reading | "RA most likely feeds the green LED." |
| You cannot tell | "Which button is which depends on resistor values that are not readable in the photo." |

### 7. Build the project

- `mode: 'asbuilt'`, real `board` size and `style`.
- Parts with the normal constructors. Leave `nets` off: the electrical check is skipped in this mode, and inventing nets would overstate what you know.
- Steps become **views**: one per group of parts on the top side, one flipped view for the wiring, then (if the user is debugging or about to power it) a check view and a hook-up view. Use `phases` to rename the groups ("Top side", "Wiring", "Hook-up").
- Run `verify.js`. Collisions come back as warnings here; a warning that a pin is "under" a neighbour's body usually means a position is one hole off. Fix what you can and leave the rest: a model that is a hole off is still useful.
- Build, render, and compare the render **side by side with the photos**. This is the real test: same parts, same places, same orientation, same wires.

### 8. Say what is and is not established

In the cover text: "Part positions are estimated from the photos, so they can be a hole or two off." In your reply, list what remains uncertain and what would settle each item: a close-up, or a specific multimeter check.

## The check view

If the user will power the board or is debugging it, give them the continuity tests that settle the inferences you made, phrased as probe points and expected results:

1. No continuity between the two pins you believe are +V and GND.
2. The pin you believe is +V reaches the chip's supply pin.
3. Each signal header pin reads its series resistor's value to the socket pin in its row.
4. With power connected, touching +V to each control pin does what you inferred (lights the green LED, sounds the buzzer).

These turn "most likely" into "confirmed" faster than any more staring at the photo.

## Debugging with an as-built model

When the board misbehaves, the model plus measurements narrows it quickly:

- A reading that is **exactly** a divider ratio (half scale, a third) on a line that should idle high means one branch of the divider is permanently connected: a switch soldered a quarter turn round, or a bridge.
- A pin that reads as driven when it should float is shorted to a neighbour; adjacent rows on the solder side are the first suspects.
- A pin that never responds has an open path: jumper, header pin, series part, joint, in that order.
- Ask for the smallest measurement that splits the possibilities, and give a table of expected values so the user can compare without interpreting.
