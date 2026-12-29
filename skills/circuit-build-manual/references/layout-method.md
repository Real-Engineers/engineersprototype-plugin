# Layout method

How to get from a netlist to hole positions that a person can solder, with wires that do not cross and a build order that works.

## Contents

1. Coordinates and names
2. The four ways to connect two points
3. Placement, in order
4. Routing patterns that avoid crossings
5. Build order and height
6. Running the checker as you go
7. A worked example

## 1. Coordinates and names

- The board is seen from the **top (component) side**, long edge toward the builder.
- Columns run left to right and are numbered from 1. Rows run top to bottom and are lettered A, B, C … Z, AA, AB.
- A hole is written row, dash, column: `F-5`. In code a hole is `[c, r]`, zero-indexed: `F-5` is `[4, 5]`.
- Everything, including the solder side, is described in top-view coordinates. The page mirrors it for the reader when the board flips; you never mirror anything yourself.
- One grid unit is 2.54 mm.

## 2. The four ways to connect two points

Perfboard with one pad per hole has no built-in connections. Every net is made from these, and each one is a different kind of work for the builder, so the manual shows them in separate steps.

| Name | What the builder does | Use for | In the project file |
|---|---|---|---|
| **Bridge** | Blob of solder (or a lead offcut) across two neighbouring pads | Two leads in adjacent holes | `bridges: [{ a: [c, r], b: [c, r] }]` |
| **Folded lead** (link) | Bends a part's own lead flat along the solder side to a pad 2+ holes away and solders it there | A resistor reaching a socket pin; an LED reaching a rail | `links: [{ path: [[c, r], …], what: 'R7 lead to socket pin 12' }]` |
| **Rail** | Lays bare tinned wire along the solder side and solders it at every pad it must join | Power and ground, any net with many pins in a line | `rails: [{ id, net, step, color, label, paths: [[…], …] }]` |
| **Flat wire** | Cuts insulated wire, strips the ends, lays it flat on the **top** side through two holes | A signal that must cross a rail or travel far | `wires: [P.wire({ id, step, net, color, path })]` |

Rules that follow from how these behave physically:

- **Everything bare on the solder side connects to every soldered pad it lies across.** A rail that passes over another net's pad is a short. Two rails that cross are a short. The checker treats them that way.
- A wire end and the pin it feeds sit in **neighbouring holes**, joined by a bridge. One hole takes one lead.
- Flat wires run along rows and columns only, never diagonally, and never share a hole or cross. A flat wire may not pass under a part body or over an occupied hole.
- Folded leads may run diagonally; they are just bent wire.
- Off-board modules connect with **Dupont jumpers** to pin headers on the board. Jumpers are not part of the netlist check: they are listed in a table for the builder.

Prefer, in this order: bridge, folded lead, rail, flat wire. A board with no flat wires at all is faster to build and looks cleaner. Reach for a flat wire only when the solder side cannot carry the connection.

## 3. Placement, in order

1. **The anchor part.** Place the largest or most constrained part first: a ZIF or IC socket, a display header, a big module footprint. Leave room for what overhangs: a ZIF lever needs about 4 holes past pin 1 and clear air to swing.
2. **Headers on the edges.** Put each pin header at the board edge nearest the pins it serves, and order its pins the same way those pins are ordered. If a header pin sits in the same column (or row) as the part pin it feeds, the connection is a straight line.
3. **Series parts in the gap.** A resistor between a header pin and a socket pin goes in the same column, between the two: header, resistor, socket, in a line. That one decision removes most of the wiring.
4. **Power.** Decide where +V and GND enter (which header pins) and which pins need them. Plan the rails now, as two long lines that do not cross: for example +V along a row near the top, GND along a row through the middle.
5. **Small clusters.** LED plus resistor, transistor plus base resistor, button plus divider: place each cluster as a unit, close to the header pin that drives it, with its ground end near the ground rail.
6. **Leave a margin.** Keep the outermost row and column free where you can; boards have mounting holes in the corners and edge pads on some styles.

Spacing rules of thumb:

- Flat resistors and diodes: leads 4 holes apart (3 minimum). Closer than that they must stand upright.
- Leave one free row or column between unrelated parts on the solder side, so a rail can pass or a blob cannot reach.
- Do not place a part pin under another part's body, or under the lead of a flat resistor or diode, and do not cross two of those leads. The checker reports all three, even on the same net.
- Tall parts (electrolytics, buzzers, headers) away from where fingers need to reach: socket levers, buttons, trimmers.

## 4. Routing patterns that avoid crossings

**Straight shot.** Header pin, series part and destination pin all in one column: one bridge at the header, one folded lead at the destination. No wire.

**Rail and drop.** Run the rail past the cluster; each part that needs the net folds one lead onto it. The rail does the distance, the leads do the last two holes.

**Rail between socket rows.** The strip between the two pin rows of a DIP or ZIF socket is free on the solder side. A rail can run through it to reach a power pin in the middle of a row.

**Nested U.** When a row of N pins must reach another row of N pins round a corner, draw the wires as nested U shapes, like lanes on a running track: the innermost wire connects the closest pair, the next wraps round it, and so on. They cannot cross because each one is strictly outside the previous one.

**Reverse the order to nest.** Nested U wires connect pin 1 to pin N, 2 to N−1, and so on. If the netlist wants 1 to 1, the wires cross. When the signal assignment is yours to choose (GPIO pins, expander ports), **reassign the signals** so the nesting works, and document the mapping in a table for the firmware. Changing a pin map in software is free; a crossing wire on the board is not.

**Jump with the right tool.** If one signal really must cross a rail, use a flat wire on the top side for that one signal: top and bottom do not touch. If many must cross, the placement is wrong; move the headers.

**Share a pad row for dividers.** Resistor ladders and dividers: line the common ends up in one row and join them with a short rail or bridges.

## 5. Build order and height

The builder flips the board to solder, and parts fall out or sit crooked if tall parts go in first. Assign steps so that:

1. Low, flat parts first: flat wires, resistors, diodes.
2. Then sockets and switches.
3. Then taller parts: LEDs, transistors, capacitors, headers, buzzers.
4. Then the solder side: joints, then bridges, then folded leads, then each rail in its own step, then trim and test.
5. Then things that plug in: chips into sockets, modules, jumpers.

A big socket may go first when it is the reference the builder counts holes from (the ZIF in the example): say so in the step. Soldering can also be split into two passes (low parts, solder, tall parts, solder) for big boards; the engine supports several flipped steps.

## 6. Running the checker as you go

Run `node scripts/verify.js project.js --map` after placing each cluster, not once at the end. Reading its output:

| Message | Meaning | Usual fix |
|---|---|---|
| `hole X is used twice` | Two leads in one hole | Move one lead a hole over and add a bridge |
| `SHORT: nets A + B are joined` | A bare conductor touches a pad of another net | A rail or folded lead passes over a foreign pad: reroute it one row over |
| `OPEN: net A is in separate pieces` | Some pins on the net are not reached | A missing bridge, link or rail segment. The message names one piece |
| `wires X and Y cross or touch` | Two flat wires share a grid point | Re-nest them, or reassign signals |
| `wire X runs into the body of P` | A flat wire passes under a part | Route round, or move the part |
| `bodies overlap: P and Q` | Footprints collide | Move one; check the real dimensions |
| `pin … is under the body of P` | A lead is hidden under another part | Move it |
| `P lead lies over hole X` | A flat resistor or diode lies across a hole that holds another part's lead or a wire end | Move or turn one of them |
| `leads of P and Q cross` | Two flat resistors or diodes cross and their bare leads can touch | Move or turn one of them |
| `bridge end … is an empty pad` | A bridge joins nothing | Wrong coordinates on the bridge |
| `net A has only one pin` (warning) | A net name used once: probably a typo | Fix the name, or name it `nc_…` if deliberate |

`--nets` lists every net with its pins: read it against your netlist once before you write the steps.

Net names are how you tell the checker your intent. Two pins with the same name must end up joined; two with different names must not. Internal connections inside a part (the pin pairs of a tact switch) are declared by the part constructor, so give both pins of a pair the same net name.

## 7. A worked example

`examples/ic-tester-5x7/project.js`: a 14-pin chip tester on 24 × 18 holes.

- **Anchor:** an 18-pin ZIF socket lying sideways, lever to the left, pins in rows H and K.
- **Headers on the edges:** an 8-pin header on the top edge above the socket and a 7-pin header on the bottom edge below it, with pins in the same column order as the socket pins they serve.
- **Straight shots:** twelve 220 Ω resistors stand in the columns between each header pin and its socket pin. Each connection is one bridge (header to resistor) and one two-hole folded lead (resistor to socket). No wires.
- **Rails:** +5V runs along row D, above the resistors' lower ends, and drops down column 4 to the socket's power pin. GND runs up a column from the bottom header, **between the socket's two pin rows** along row J, and along row O under the buttons.
- **Clusters:** LED resistors, the buzzer driver and the button ladder sit to the right of the socket, each fed straight down from its own header pin and each ending on a rail.
- **Result:** no top-side wires; 27 bridges, 16 folded leads, two rails; every hole verified.

An earlier design of the same project used a 16-I/O expander and needed fourteen signals to travel from the expander's two sides to the socket's two sides. That was done with two sets of seven **nested U** flat wires, and by **reversing the port order** (socket pin 1 to port bit 6, pin 2 to bit 5 …) so that the nesting worked, with the mapping given to the firmware as a table.
