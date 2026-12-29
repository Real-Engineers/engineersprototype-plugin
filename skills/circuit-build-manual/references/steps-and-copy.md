# Steps and wording

The manual borrows its shape from brick-set instruction booklets: each page adds a few pieces, shows exactly where they go, and lists what you need for that page. The reader never has to hold more than one idea at a time.

## Splitting a build into steps

**One idea per step.** A step is one kind of part going into one area, or one kind of soldering work. "Six resistors above the socket" is a step. "Six resistors, two LEDs and the buzzer" is three.

A workable size: up to about a dozen identical parts, or two to four different parts that form one cluster (an LED and its resistor; a transistor, its two resistors and the buzzer it drives). The checker warns when a step mixes too many kinds.

**The standard sequence**

| # | Step | Phase | Notes |
|---|---|---|---|
| 0 | Cover | `cover` | The finished build, a two-sentence description, how many steps, and what kind of work it is |
| 1 | Read the board | `place` | Orientation, how holes are named, where the rails will run. No parts. Always include it |
| 2… | Place parts | `place` | Low to tall (see `layout-method.md`, section 5). One cluster per step |
| | Flip and solder every pin | `solder`, `flip` | All joints at once, with the count |
| | Bridge the neighbours | `solder`, `flip` | All bridges |
| | Fold the long leads | `solder`, `flip` | All folded leads |
| | One step per rail | `solder`, `flip` | Each rail's route spelled out hole by hole |
| | Trim and check | `solder`, `flip` | Multimeter checks before power, with expected readings |
| | Plug in | `finish` | Chips into sockets; each off-board module and its jumpers as its own step |
| | First power-up / test | `finish` | What the builder should see when it works |

Fit this to the project: no rails means no rail steps; a big board may solder in two passes; an as-built model has "views" instead (see `as-built-from-photos.md`).

**The last step should show it working**: use `fx` to close levers, light LEDs and put text on a display, so the cover and the final step look like the goal.

## What every step contains

| Field | Content |
|---|---|
| `title` | What goes on, as a noun phrase: "Top protection resistors", "GND rail". Not "Step 3" and not a sentence |
| `say` | One to three short paragraphs: what, where (in holes), and which way round |
| `tip` | Optional. One practical thing a first-timer would not know: how to bend leads, what the colour bands are, how to stop parts falling out on the flip |
| tables | Automatic for wires, folded leads and jumpers. Add your own for pin maps and test readings |

The parts box (quantity, thumbnail, name) is generated from the parts assigned to the step, so do not repeat it in the text.

## Wording

Write for someone holding a soldering iron in one hand.

- **Holes, not directions.** "R13 from `B-14` to `F-14`", not "put the resistor to the right of the LED". Use `${H(c, r)}` so holes render as chips. For a repeated row, give the first and last: "one per column from 5 to 10, leads in rows B and F".
- **Orientation in terms of what the builder can see**: "long leg at `G-14`", "flat face toward the buttons", "notch toward the lever", "stripe toward the edge". Never "cathode to GND" alone.
- **Say the value and how to recognise it** the first time: "220 Ω reads red-red-brown", "marked 104". `CM.resistor(value).bands` gives the band names.
- **Active voice, present tense, short sentences.** "Turn the board over its long edge." "Solder each pin to its own pad."
- **Numbers the builder can check**: how many joints, how long to cut a wire, what the multimeter should read.
- **One warning where it matters, with the reason**: "D0 and D1 stay empty so USB upload keeps working." Do not scatter cautions on every step.
- **Bold only the names of things** being introduced (`<b>H_TOP</b>`). No emoji, no exclamation marks.
- Use the same name for a thing everywhere: if it is "folded lead" in the layout method, it is not "jumper" or "link" in the step text. Reserve "jumper" for Dupont cables.

**Example**

> **PASS and FAIL LEDs**
>
> R13 (220 Ω) from `B-14` to `F-14`, then the green LED right below it: long leg at `G-14`, short leg at `H-14`.
>
> R14 (220 Ω) from `B-15` to `F-15`. The red LED sits lower: long leg at `I-15`, short leg at `J-15`.
>
> *Tip:* The two-hole gap between R14 and the red LED is closed with a folded lead in step 11.

## The check step

Before power goes on, give the builder three or four continuity or resistance checks with expected results, chosen to catch the failures that destroy parts:

- no continuity between the power rails
- each supply pin actually reaches its rail
- one or two series resistances measured end to end (proves the bridge and the fold on that path)
- any divider or pull-up reads its value

Phrase each as probe points and an expected reading: "About 220 Ω from each D pin on the headers to its socket pin."

## The cover

Two short paragraphs: what the thing is and does; then how many steps, split by kind of work, and anything unusual about the build ("There are no wires on the board"). One tip that teaches the interface: tap a part to see its value and holes.

## Part `info` text

Shown when a part is tapped. One or two sentences: what the part does in this circuit, plus the orientation cue or the hole of its key pin. This is where "why is this resistor here?" gets answered, so the step text can stay short.
