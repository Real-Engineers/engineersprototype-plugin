# Project JSON v1

Use this format for data-only perfboard builds. Start with [one resistor](../examples/minimal/project.json) or the [555 blinker](../examples/555-blinker/revision-3.json). The [schema](../schema/project-v1.schema.json) defines structure. The [starter library](library.md) supplies revision 2 of T01 and P01–P09. Existing projects can still pin the [revision 1 geometry](../scripts/records.json).

## Document an existing board

For photos use the [as-built schema](../schema/asbuilt-v1.schema.json) and [estimated tester example](../examples/as-built-7x9/project.json). Both formats use the same verification and build commands. In the MCP service request `get_guide` with `topic: "schema"` and `mode: "asbuilt"`.

- Set `mode` to `asbuilt` and pin the counted board. Set `evidence` to `photos` when you inspected the images or `reported` when relying on someone else's observations. Give specific unresolved `questions` and ways to settle them.
- Start with one `cover`, then describe the board in `top`, `under` and `review` views. All parts are visible from the beginning. The viewer flips automatically on an `under` view.
- Assign each part to a top view. Use a physical shape, an ID, a note, `confidence` of `observed`, `inferred` or `uncertain`, and `value: null` where a marking is unknown. Give a single anchor hole for a socket, header or switch. Include `n` and `dir` for a socket or header. Use three holes for a TO-92 package and two for the other shapes. Give LEDs the observed lens color.
- For underside traces include `alignment` with a clockwise rotation, `mirror: true` and at least two distinct landmarks. Give each `under` trace a unique ID, an underside view, confidence, a note and a path in `pts`. Use zero-based top-view [column, row] pairs. Decimals and up to two grid intervals beyond the outer holes allow for curved wires at the edge. Set `bare: true` for a suspected exposed lead.

Keep photos, handles, nets and solder instructions out of the JSON. The result stays **estimated from photos** with electrical checks skipped. A verified design requires a separate build project and independent evidence for the parts, wiring and connections.

## Run locally

Install dependencies in the skill directory with `npm ci` once, or `npm ci --omit=dev` for JSON validation and building without browser tests. Use Node.js 22 for development. The trusted local [JavaScript workflow](project-format.md) still works with Node.js 16+ alone.

```sh
node scripts/verify.js examples/555-blinker/revision-3.json --map --nets
node scripts/verify.js examples/555-blinker/revision-3.json --json
node scripts/build.js examples/555-blinker/revision-3.json --inline-three --out dist
```

The CLI returns 0 on success, 1 on validation errors and 2 for missing arguments. Check the exit status before using output. A failed build leaves any earlier files in the output directory untouched. Open `dist/index.html` for the manual. Use `dist/preview.html` for browser tests on this machine.

## Write a project

1. Set `schemaVersion` to 1 and `mode` to `build`. Give the project an ID, a positive revision and a title. Give a copy a new ID and keep `source: {id, revision}` pinned to its original build. The checker uses the source to select the B02–B23 circuit checks. A local example using its original ID keeps those checks across project revisions.
2. Select a board by ID and revision. T01 has 20 columns and 14 rows, isolated pads and a 2.54 mm pitch. Use top-view holes such as `F-5` throughout. The resolver converts them to zero-based grid coordinates. The viewer handles the flip.
3. Assign each instance its own ID, a part record ID, revision and step. Keep the net list in physical pin order. Give connected pins a common net name. Use JSON `null` for each intentionally unused pin. The resolver assigns a separate unconnected net to each.
4. Describe the actual conductors separately. A bridge is a pair of adjacent holes. Start each folded path at a different bendable lead and include every bend in order. Use bare wire for socket, terminal, switch and header connections. A rail has a declared net and one or more paths. An insulated wire has one net, a path along rows and columns, and a free hole at each end. Use [layout guidance](layout-method.md) for routing.
5. Write a cover followed by placement, flipped solder steps, a pre-power step with phase `check`, then optional `finish` steps with the component side up. Set `solder.joints` and optionally `solder.bridges` and `solder.folds` to step IDs. Insert a chip after the check.
6. Use plain text. In `say`, write `{R1.1}` for R1 pin 1 or `{X1.8}` for socket pin 8. Use `{joints}`, `{bridges}` and `{folds}` for counts. The resolver regenerates these and the routing tables on each check. Pin tokens also work for a seated chip or Nano. The checker rejects conflicting explicit buzzer diameters and polarity callouts in the title, instructions or tip. Review other free text and literal coordinates after every edit.
7. Check the file. Fix blocking errors, review warnings and compare the resolved nets with the intended schematic. Inspect the views before handing over a manual.

| Records | Placement | Net order |
| --- | --- | --- |
| P01–P03 axial resistors | Two aligned holes four intervals apart in revision 2 | First, second |
| P04 ceramic capacitor | Two adjacent holes, or two intervals with `formed: true` for P04@2 if the leads allow it | First, second |
| P05 electrolytic | Two adjacent holes | Positive, negative |
| P06 red LED | Two adjacent holes | Anode, cathode |
| P07 NE555 | `into` names the socket. Omit holes, direction and nets. | Inherited from socket |
| P08 DIP socket | One anchor hole for pin 1 and `dir` along pins 1–4 | Pins 1 through 8 |
| P09 terminal | One anchor and `dir` toward pin 2, two intervals away | Negative, positive in the example |
| P10–P12 resistors | Four intervals, or five for P12 where needed | First, second |
| P13, P18, P24, P25 LEDs | Two adjacent holes | Anode, cathode |
| P14 tactile switch | One anchor. Use `right` for row pairs or `down` for column pairs | Four entries `[A,A,B,B]` with two distinct nets |
| P15 2N7000 | Three adjacent holes in a straight line | Source, gate, drain for the specified variant |
| P16, P17 active buzzers | Three or two intervals respectively | Positive, negative |
| P19 classic Nano | `hosts: ["HA","HB"]` with two P20 strips six intervals apart, starting at the USB end | D12 row first, then D13 row. Inherit header pins |
| P20, P23, P28–P30 female headers | One anchor and `dir` along the row | One net per contact, including nulls |
| P21 Uno, P22 LCD, P32 74HCT125 adapter | Off-board `extras` with a position and finish step | Use named contacts in `jumpers` |
| P26 ZIF, P27 DIP-14 | Anchor the ZIF at pin 1. Set the chip's `into` to the socket ID | Occupy contacts 1–7 and 12–18 at the lever end |
| P31 SN74HCT125N | Anchor the soldered DIP at pin 1 and set `dir` toward pin 2 | All 14 DIP pins, with active-low enables in catalogue order |
| P34 trimpot | Three adjacent holes in a straight line | Pin 1, wiper, pin 3 |
| P57 1N4148, P58 BAT85S glass diodes | Two aligned holes four intervals apart | Anode, cathode. The black band is the cathode |
| P59 2N3904 | Three adjacent holes in a straight line | Emitter, base, collector |
| P60 light sensor | Two adjacent holes | Collector, emitter. The flat edge and short lead are the collector |
| P61 thermistor | Two adjacent holes | First, second |
| P62 100 µF electrolytic | Two adjacent holes | Positive, negative |
| P63 LM393P | `into` names a P08 socket. Omit holes, direction and nets | Inherited from socket |

Check actual lead spans and body sizes. P05 assumes a 2 mm pitch formed to 2.54 mm. P07@2 requires P08@2. Insert seated chips and the Nano after the unpowered check. The headers and sockets account for their solder joints. See [B06](../examples/nano-traffic-light/project.json) for the two-row placement.

For [B07](../examples/uno-lcd-counter/project.json), each jumper has `from`, `to`, `sig`, `kind` and a finish `step`. An endpoint names a free header hole or an extra ID and pin. The resolver checks contact reuse, gender and signals, including Uno A4/SDA and A5/SCL. A module must appear by the step that connects it. Keep the Uno and LCD outlines clear of each other and the board edges. The check uses catalogue body dimensions and omits plugs and cable bends.

For an edited reference, keep its `source` ID and revision. B02–B23 checks use stable component IDs, pin groups, supply and controller signal names and jumper pairs. Private net names may change together. Resistor, thermistor and ceramic capacitor lead order may reverse when their connections are unchanged. A new layout can still fail the circuit check if it reverses polarity or omits a connection. A match does not establish electrical performance or physical fit.

Use optional `supplies` for items outside the board assembly. Each entry has a `kind` of `external`, `tool` or `consumable`, a plain-text `description` and a positive integer `quantity`. The checker calculates wire lengths and counts installed components separately.

## Integrate the checker

```js
const { checkJSON } = require('./scripts/project.js');
const { report, project } = checkJSON(jsonText);
if (report.canPreview) {
  // Pass the resolved project to the trusted viewer.
} else {
  console.log(report.errors);
}
```

`checkJSON` accepts up to 512 KiB of JSON text. `checkProject` accepts an already parsed JSON value. An optional second argument is a trusted record snapshot supplied by the application. Keep it separate from the input. Never pass user filenames, scripts, shells or catalogue definitions to a hosted build process. The local JavaScript adapter executes code and is only for trusted files.

- `needs_correction` returns errors and omits the renderable project. Input errors include the failing field path. Layout errors include the affected elements in the message and, where available, hole, item or net details. A resolved layout also returns the map, net summary and bill of materials.
- `layout_checked` means the submitted routing agrees with declared net names and the supported layout checks passed. The report lists checks, skipped checks and warnings. The cover includes scope and a bill of materials.
- `estimated` applies to legacy photo projects. Electrical connectivity is skipped. Results do not establish actual part identity, circuit function or safe operating ratings.

For example, `tests/invalid/occupied.json` in the source repository produces `HOLE_OCCUPIED` for R3 and LED1 at F-5. `tests/invalid/version.json` produces `UNSUPPORTED_VERSION`.

The 555 reference intent follows the pin table, astable circuit and supply bypass guidance in the [TI xx555 datasheet](https://www.ti.com/lit/ds/symlink/ne555.pdf). Pin 5 is left unused in this parts-limited example. The 100 nF capacitor is across the supply. No physical test or independent engineering sign-off is implied.
