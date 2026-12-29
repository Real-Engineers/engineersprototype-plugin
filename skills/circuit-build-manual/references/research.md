# Researching the real parts

A layout is only as good as the dimensions under it. A buzzer that is 12 mm across covers five holes, not three; a ZIF socket overhangs its pins by more than a centimetre at the lever end; a tact switch needs a 3 × 2 hole spacing, not 2 × 2. Get these from sources, not from memory, before placing anything.

## Contents

1. What to find for each part
2. Where to find it
3. Looking at reference photos
4. The parts table
5. Typical perfboard sizes
6. Dimensions of common parts
7. Pinouts that vary

## 1. What to find for each part

| Fact | Why the layout needs it |
|---|---|
| Body size (length × width × height, or diameter × height) | Footprint for collision checks; height decides build order |
| Pin count and pin spacing, in mm | Converted to holes: spacing ÷ 2.54. Parts that are not on a 2.54 mm grid (5.08 mm terminals, 7.6 mm buzzers, 6.5 × 4.5 mm switches) are where layouts go wrong |
| Pin order and polarity | Which hole each net goes to; what the step text tells the builder to look for |
| Which pins are joined inside | Tact switches, some sockets and DIP switches join pins internally. The checker needs to know |
| Lead thickness | Thick pins (ZIF sockets, screw terminals, TO-220) may not fit a 1.0 mm hole; warn the builder |
| Appearance: colour, markings, shape | So the 3D model and the step text match the part in the builder's hand |

## 2. Where to find it

In order of trust:

1. **The manufacturer's datasheet**, mechanical drawing page. Search `<part number> datasheet` and look for the dimensioned outline. This is the source for sizes and pin order.
2. **A distributor product page** (Digi-Key, Mouser, LCSC, RS) for a specific part number: usually repeats the key dimensions and links the datasheet.
3. **Module documentation** for breakout boards (Arduino, Adafruit, SparkFun, Waveshare): board outline, header positions, pin names.
4. **Seller listings and photos** for generic parts with no real datasheet (cheap buzzers, perfboards, LCD backpacks). Useful for appearance and rough size; treat numbers as approximate.

When sources disagree or you find nothing, measure by proportion from a clear photo against a known feature (pin pitch is 2.54 mm on almost everything), and mark the result as an estimate.

## 3. Looking at reference photos

The goal of a reference photo is to **see** the part: its colour, its markings, where pin 1 is, how tall it stands. That only counts if you looked at it.

- If you have a tool that fetches an image and shows it to you (a web fetch that returns images, a file read on a downloaded image, a browser screenshot), use it and study the image.
- Some image search tools show results to the user without returning the pixels to you. If that is your situation, you have **not** seen the part. Say so in your reply, build the model from datasheet dimensions, and ask the user to compare the model with the part in their hand.
- The best reference is the user's own part. If they can send a photo of the actual component next to a ruler or on the perfboard, ask for it for anything unusual.
- Do not copy logos or brand artwork onto models. Generic markings and part numbers are fine.

What to take from a photo, per part: body colour, marking text, the shape of the outline seen from above, which end has the notch/dot/stripe/flat, pin count per side, and relative height against neighbours.

## 4. The parts table

Before layout, write the findings down as a table and keep it with the project (as a comment block at the top of `project.js`, or a `parts.md` next to it). This is what you point to when the user asks "is this the right buzzer?".

```
Part             Source                         Body (mm)        Pins / spacing            Holes     Notes
ZIF socket 18p   maker's datasheet             ~33 x 15 x 12    2 x 9, 2.54 / 7.62 rows   9 x 4*    lever end overhangs ~10 mm; pins thicker than 1 mm
Buzzer 5 V       seller listing (approx)        dia 12 x 9.5     2, 7.6 apart              3 apart   "+" marked on top
2N7000           onsemi datasheet               TO-92            3, 1.27 -> splay to 2.54  3 in line S-G-D facing flat. BS170 is reversed
Tact switch      generic 6x6 drawing            6 x 6 x 4.3      4, 6.5 x 4.5              4 x 3     pins joined in pairs across the 6.5 mm span
```

`*` footprint including body, not just pins. Mark each row measured, datasheet or estimate.

## 5. Typical perfboard sizes

These are the hole counts commonly sold for each nominal size (2.54 mm pitch, one pad per hole). Sellers differ by a row or column, so **always ask the user to count rows and columns on their board** and build to that.

| Nominal size | Typical holes (rows × columns) | Usual finish |
|---|---|---|
| 2 × 8 cm | 6 × 28 | green, double-sided |
| 3 × 7 cm | 10 × 24 | green, double-sided |
| 4 × 6 cm | 14 × 20 | green, double-sided |
| 5 × 7 cm | 18 × 24 | green, double-sided; also brown phenolic |
| 7 × 9 cm | 26 × 31 | green, double-sided |
| 9 × 15 cm | 30 × 48 | brown phenolic, single-sided |

Board styles in the engine: `phenolic` (brown, copper rings on the solder side only), `green` and `blue` (FR4 with tinned pads on both sides). Stripboard, where whole rows are joined by copper strips, is **not** supported by the checker: its connectivity rules are different. If the user has stripboard, say so rather than treating it as perfboard.

## 6. Dimensions of common parts

Standard values the built-in models use. One grid unit is 2.54 mm.

| Part | Body | Pin spacing | In holes | Height above board |
|---|---|---|---|---|
| Resistor, 1/4 W axial | 6.3 × 2.3 mm | bend to 10.16 mm | 4 apart (min 3); upright if closer | 2.5 mm flat |
| Diode 1N400x | 5 × 2.7 mm | 10.16 mm | 4 apart | 3 mm |
| Ceramic disc / MLCC capacitor | ~5 mm wide | 2.54 or 5.08 mm | 1 or 2 apart | 5–7 mm |
| Electrolytic 5 × 11 mm | dia 5 | 2 mm | 1 apart | 11 mm |
| Electrolytic 8 × 12 mm | dia 8 | 3.5 mm | 1 apart (splay) | 12 mm |
| LED 3 mm | dia 3, flange 3.8 | 2.54 mm | 1 apart | 5.5 mm |
| LED 5 mm | dia 5, flange 5.8 | 2.54 mm | 1 apart | 8.6 mm |
| TO-92 transistor | 4.5 × 3.6 mm | 1.27 mm, splayed | 3 in a row | 6–9 mm |
| TO-220 regulator | 10 × 4.5 mm, tab 15 mm tall | 2.54 mm | 3 in a row | 16–19 mm |
| DIP IC, narrow | 6.4 mm wide | 2.54, rows 7.62 | rows 3 apart | 4 mm (9 in a socket) |
| DIP IC, wide (24–40 pin) | 13.9 mm wide | 2.54, rows 15.24 | rows 6 apart | 4 mm |
| ZIF socket, narrow | ~15 mm wide, pins + ~12 mm long | 2.54, rows 7.62 | rows 3 apart; body 4 holes past pin 1 | 12 mm, lever 20+ |
| Tact switch 6 × 6 | 6 × 6 mm | 6.5 × 4.5 mm | 4 × 3 holes (3 and 2 apart) | 4.3–5 mm |
| Buzzer 12 mm | dia 12 | 7.6 mm | 3 apart | 9.5 mm |
| Pin header, female | 2.54 per pin | 2.54 | 1 apart | 8.5 mm |
| Pin header, male | 2.54 per pin | 2.54 | 1 apart | 2.5 mm plastic, 6 mm pin |
| Screw terminal, 5.08 mm | 5.08 per way × 7.6 deep | 5.08 | 2 apart | 10 mm |
| Trimmer 3296W | 9.5 × 4.8 mm | 2.54 | 3 in a row | 10 mm |
| Slide switch SS12D00 | 8.6 × 4.4 mm | 2.5–3 mm | 3 in a row (bend slightly) | 5 mm + lever |
| Crystal HC-49S | 11 × 4.7 mm | 4.88 mm | 2 apart | 3.5 mm |
| Arduino Uno R3 | 68.6 × 53.4 mm | headers 2.54 | 27 × 21 units | 13 mm |
| 1602 LCD + I2C backpack | 80 × 36 mm | 4-pin header | 31.5 × 14.2 units | 13 mm |

## 7. Pinouts that vary

State these as assumptions and tell the builder to check the datasheet for their exact part:

- **TO-92 transistors**: pin order differs between part numbers and sometimes between manufacturers of the same number. 2N7000 is S-G-D and BS170 is D-G-S (facing the flat). 2N2222A in TO-92 is E-B-C; P2N2222A is C-B-E. BC547 is C-B-E.
- **Regulators**: 78xx is IN-GND-OUT; 79xx and LM317 are different.
- **LCD backpacks**: I2C address 0x27 or 0x3F depending on the expander chip.
- **Tact switches**: which pin pairs are joined internally. On the 6 × 6 mm type the pairs run across the longer (6.5 mm) leg span. A switch soldered a quarter turn round is permanently "pressed".
- **LED legs**: long leg is the anode on new parts; trimmed or recycled LEDs need the flat on the flange (cathode) instead.
- **Electrolytic capacitors**: the stripe marks the negative lead.
