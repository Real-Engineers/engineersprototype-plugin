# Project file format

A project is one JavaScript file that defines a global function `buildProject()` returning a plain object. The page engine (`assets/engine.js`) and the checker (`scripts/verify.js`) both read it. The file runs in the browser and in Node, so keep it to plain data and pure functions: no DOM, no `require`, no three.js at the top level. The global `CM` (from `assets/helpers.js`) is available.

Start by copying an example: `examples/ic-tester-5x7/project.js` for a designed build, `examples/as-built-7x9/project.js` for an existing board, `examples/part-zoo/project.js` to see every part type.

## Contents

1. Skeleton
2. `meta` and theming
3. `board`
4. `steps`
5. Parts: the `CM.P` constructors
6. Top-side wires
7. Solder side: `bridges`, `links`, `rails`, `solder`
8. Off-board: `extras` and `jumpers`
9. Step effects (`fx`) and views
10. As-built mode and `under`
11. Custom parts
12. Helpers reference

## 1. Skeleton

```js
function buildProject() {
  const G = CM.grid(24, 18), H = G.H, hole = G.hole, P = CM.P;
  const parts = [], bridges = [], links = [];
  // ... push parts, bridges, links ...
  return {
    meta: { id: 'my-board', title: 'My board build manual', brand: 'My board', sub: '5 × 7 cm', description: '…' },
    mode: 'build',                       // or 'asbuilt'
    board: { cols: 24, rows: 18, widthMM: 70, heightMM: 50, style: 'phenolic' },
    steps: [ /* cover first */ ],
    parts, wires: [], bridges, links, rails: [], extras: [], jumpers: [],
    solder: { joints: 'joints', bridges: 'bridges', folds: 'folds' }
  };
}
```

Coordinates are `[c, r]`: column and row, zero-indexed, seen from the top side. `G.hole(4, 5)` gives the text `F-5`; `G.H(4, 5)` gives the same wrapped in the hole-chip markup for step text.

## 2. `meta` and theming

| Field | Use |
|---|---|
| `id` | Short slug. Used for the saved-step key in the reader's browser; keep it stable across rebuilds |
| `title` | Page title: a real name, two to four words |
| `brand`, `sub` | The small badge at the top-left of the 3D stage: name and one line under it |
| `description` | Two or three plain sentences on what the page is. Goes into the page's description tags |
| `theme` | Optional CSS token overrides, e.g. `{ accent: '#ff3d9a', 'accent-ink': '#1a0010' }`. Token names are in `references/ui-ux.md` |

For a bigger restyle, copy `assets/shell.html`, edit the copy, and build with `--shell path/to/copy.html`.

## 3. `board`

| Field | Use |
|---|---|
| `cols`, `rows` | Hole counts. Count the real board |
| `widthMM`, `heightMM` | Real outline. Defaults to the hole area plus 8 mm; give the real size so margins look right |
| `style` | `'phenolic'` (brown, copper rings underneath), `'green'` or `'blue'` (tinned pads both sides) |
| `colors` | Optional overrides of the style: `{ top, bot, edge, label, hole }` |
| `labels` | Print row letters and column numbers on the board. Default: on for builds, off for as-built |
| `railGuides` | Draw faint lines on the top side where rails run underneath. Default on |
| `mountHoles` | Corner holes. Default on |

## 4. `steps`

An array. `steps[0]` is always the cover (`phase: 'cover'`); it shows the finished build. Every other entry is one numbered step.

```js
{ id: 'leds', phase: 'place', title: 'PASS and FAIL LEDs',
  say: `<p>R13 (220 Ω) from ${H(13, 1)} to ${H(13, 5)} …</p>`,
  tip: 'One practical hint.',            // optional
  flip: true,                            // show the solder side for this step
  tables: [{ title, head: [..], rows: [[..]], open: true, mono: [0, 2] }],   // optional extra tables
  fx: { … }, view: { … }, tone: 'solder' }                                   // optional, see section 9
```

- `id` is how parts, wires, rails, extras and jumpers say when they appear (`step: 'leds'`). Order in the array is the build order.
- `phase` groups steps and colours them. Built in: `place`, `solder`, `finish`. Rename or add phases with a top-level `phases: { place: 'Place parts', wiring: 'Wiring' }`; give a step `tone: 'solder'` or `'finish'` to pick the colour for a custom phase.
- `say` is HTML: short paragraphs, `<b>` for names, `${H(c, r)}` for holes. The tokens `{joints}`, `{bridges}` and `{folds}` are replaced with the real counts.
- Tables for wires, jumpers and folded leads are added automatically to the step they belong to. Use `tables` for anything else (pin maps, test readings).

## 5. Parts: the `CM.P` constructors

Each returns a part object; push it into `parts`. Common fields on all of them: `id` (unique, shown as the label), `step`, `info` (one or two sentences shown when the part is tapped), and optionally `value`, `title`, `name`, `label` to override the generated text.

`nets` gives a net name per pin, in the order listed. Pins with the same name must end up connected; different names must not. Leave a pin's net out (or `null`) and it is treated as deliberately unconnected.

| Constructor | Required fields | Notes |
|---|---|---|
| `P.res` | `value`, `from`, `to`, `nets: [a, b]` | `value` like `'220'`, `'4.7k'`, `'1M'`; colour bands are computed. 3+ holes apart lies flat, closer stands upright. `body: 'blue'` for metal film |
| `P.diode` | `anode`, `cathode`, `nets: [a, k]` | Band at the cathode end. A `package` naming DO-35 draws a glass body |
| `P.photo` | `collector`, `emitter`, `nets: [c, e]` | Clear 5 mm phototransistor. The flat edge and short lead mark the collector |
| `P.ntc` | `from`, `to`, `nets` | Coated radial thermistor, either way round |
| `P.cap` | `from`, `to`, `nets` | Ceramic disc. `value` e.g. `'0.1 µF'` |
| `P.ecap` | `plus`, `minus`, `nets: [+, −]` | Radial electrolytic. `dia`, `height` in mm (default 5 × 11) |
| `P.led` | `anode`, `cathode`, `nets: [a, k]` | `color`: red, green, yellow, orange, blue, white or a hex. `size`: 3 or 5 |
| `P.to92` | `pins: [[c,r] × 3]`, `nets` | List holes in datasheet order 1-2-3 (as read facing the flat). The flat then faces the builder when pins run left to right. `names: ['S','G','D']` |
| `P.to220` | `pins × 3`, `nets` | Same ordering rule; printed face where the TO-92 flat would be |
| `P.rgbled` | `from`, `dir`, `nets: [red, cathode, blue, green]` | Common cathode. Four leads one hole apart. `names` sets another lead order |
| `P.piezo` | `from`, `to`, `nets` | Passive sounder without polarity; pins 2 holes apart |
| `P.relay` | `pin1`, `dir`, `nets` | DIP signal relay. Nets for pins 1, 4, 6, 8, 9, 11, 13 and 16 in that order |
| `P.dipsw` | `pin1`, `dir`, `nets`, `state: [true, false]` | DIP switch. Switch 1 joins pin 1 to the pin facing it. ON is away from pin 1 |
| `P.buzzer` | `plus`, `minus`, `nets` | 12 mm; pins 3 holes apart. `dia` in mm |
| `P.tact` | `at: [c, r]` (top-left hole), `nets: [rowA, rowB]` | Covers 4 × 3 holes. The two pins on each row are joined inside. `vertical: true` turns it. `cap: '#hex'` colours the button |
| `P.header` | `from`, `n`, `dir` (`'right'` or `'down'`), `nets: [..]` | `kind: 'female'` (default) or `'male'`. `names: [..]` per pin |
| `P.dip` | `n`, `pin1`, `dir`, `nets` | IC socket (`socket: true`, default) or soldered chip (`socket: false`, `value: 'NE555'`). `wide: true` for 0.6" parts. `chip: 'label'` seats a chip in the socket in the same step |
| `P.zif` | `n`, `pin1`, `dir`, `nets` | ZIF socket; lever at the pin-1 end. Body extends about 4 holes beyond pin 1 |
| `P.chip` | `into: 'socketId'`, `chipLabel` | A chip pushed into a `dip` or `zif` in a later step. `n` and `offset` place a smaller chip in a bigger socket |
| `P.trimpot` | `pins × 3`, `nets` | 3296-style, pins in a line |
| `P.terminal` | `from`, `n`, `dir`, `nets` | 5.08 mm screw terminal: pins two holes apart |
| `P.slide` | `pins × 3`, `nets` | Small slide switch |
| `P.crystal` | `from`, `to`, `nets` | HC-49S, two holes apart |
| `P.custom` | `type`, `pins: [{ at, net, name }]`, `opts` | A type you define in `customParts` (section 11) |

**Dual-row parts (`dip`, `zif`):** `pin1` is the hole of pin 1 and `dir` is the direction pins 1…n/2 run. Seen from the top, numbering is counter-clockwise, so the second row is to the left of the direction of travel:

| `dir` | Pin 1 is at | Second row |
|---|---|---|
| `'down'` | top-left | to the right |
| `'right'` | bottom-left | above |
| `'up'` | bottom-right | to the left |
| `'left'` | top-right | below |

`nets` for these may be an array in pin order or an object keyed by pin number (`{ 7: 'GND', 14: '5V' }`); pins not listed are unconnected.

## 6. Top-side wires

```js
wires: [ P.wire({ id: 'W1', step: 'wires', net: 'SDA', color: '#f2c21a', path: [[18, 3], [18, 6], [30, 6]], info: 'SDA to the header' }) ]
```

`path` is a list of holes; each leg is horizontal or vertical. Both ends go through holes, so the end holes must be free, and each end needs a bridge to the neighbouring pin it feeds. The cut length (run plus 4 mm bare at each end) is computed and shown in the step's wire table.

## 7. Solder side

```js
bridges: [{ a: [4, 0], b: [4, 1] }],                                   // neighbouring pads only
links:   [{ path: [[4, 5], [4, 7]], what: 'R7 lead to socket pin 12', list: false }],
rails:   [{ id: 'GND', net: 'GND', step: 'rail-gnd', color: '#3d4a5c', label: 'GND rail',
            paths: [ [[9, 17], [9, 9], [23, 9]], [[9, 14], [23, 14]] ] }],
solder:  { joints: 'joints', bridges: 'bridges', folds: 'folds' }      // which step shows each
```

- `links[].what` is the row text in the folded-leads table. `list: false` leaves a link out of that table: use it for a repeated pattern you describe once in the step text.
- A rail has one or more `paths`; each is a polyline through holes. All paths of one rail are one conductor only if they touch.
- `solder` names the steps in which all joints, all bridges and all folded leads appear. If `bridges` or `folds` is left out, they appear with the joints. Each rail appears at its own `step`.
- Rail `color` is for the diagram only; pick distinct colours per net (red for +V, slate for GND works).

## 8. Off-board: `extras` and `jumpers`

```js
extras: [
  { id: 'UNO', type: 'uno', step: 'uno', pos: [48, 12], info: '…' },
  { id: 'LCD', type: 'lcd1602', step: 'lcd', pos: [48, -12], lines: ['HELLO', 'WORLD'] },
  { id: 'ESP', type: 'module', step: 'hookup', pos: [50, 10], size: [26, 48], color: '#1f4fa3', text: 'DEVKIT', label: 'devkit', title: 'ESP32 dev board',
    headers: [{ names: ['3V3', 'GND', 'IO1'], from: [1.9, 6], dir: 'z' }],                    // positions in mm from the module's top-left corner
    blocks: [{ size: [16, 3, 18], at: [13, 30], color: '#b9bec6' }] }                         // [width, height, depth] mm at centre [x, z] mm
],
jumpers: [
  { step: 'uno', sig: 'D8', from: { hole: [9, 0] }, to: { extra: 'UNO', pin: 'D8' } },
  { step: 'lcd', sig: 'SDA', kind: 'M-F', from: { extra: 'LCD', pin: 'SDA' }, to: { extra: 'UNO', pin: 'A4' } }
]
```

- `pos` is the centre of the module in board grid units (`[x, z]`; the board's hole A-1 is `[0, 0]`). Put modules to the right of or behind the board, far enough that jumpers arc clearly: 20+ units from the board edge.
- `uno` pin names: `D0`–`D13`, `A0`–`A5`, `5V`, `3V3`, `GND`, `GND2`, `GND3`, `VIN`, `IOREF`, `RESET`, `AREF`, `SDA`, `SCL`.
- `lcd1602` pin names: `GND`, `VCC`, `SDA`, `SCL`. `lines` is the idle text.
- `module` is a generic breakout: a coloured PCB with named header pins. `headers[].dir` is `'x'` or `'z'`; `kind: 'male'` for pin headers. Use it for any dev board or sensor module; if it needs to look right, give real size, colour and a few `blocks` for the big components.
- A jumper end is either `{ hole: [c, r] }` (must be a header pin on the board) or `{ extra, pin }`. `kind` is the cable type shown to the reader (`'M-M'` default, `'M-F'`, `'F-F'`). `color` is optional; power, ground and I2C get conventional colours automatically.
- The step's jumper table is generated from these.

## 9. Step effects and views

`fx` on a step sets the state of the model while that step shows. The cover uses its own `fx`, or the last step's if it has none.

```js
fx: { lever: { ZIF: 'closed' },            // ZIF levers are upright (open) unless closed here
      led: ['LED_G'],                      // LEDs listed here glow
      lcd: { LCD: ['74LS08   14-PIN ', 'G1 G2 G3 G4 PASS'] } }   // text on an lcd1602 extra
```

The camera frames each step's new items automatically. Override it only when the automatic framing is wrong:

```js
view: { at: [12, 8], radius: 14, dir: [0, 0.86, 0.5] }      // look at this board point, this wide, from this direction
```

## 10. As-built mode and `under`

`mode: 'asbuilt'` is for a board that already exists (see `references/as-built-from-photos.md`):

- every part is visible from the start; steps become guided **views** that highlight one group at a time
- the checker skips electrical checks and reports collisions as warnings, because positions are estimates
- tapping a part says its position is estimated, instead of listing holes

`under` holds free-form wires on the solder side, traced from a photo:

```js
under: [ { id: 'W4', step: 'under', pts: [[-0.2, 5.9], [5, 8.2], [17, 10.9]], note: '+5V across to the pull-up' },
         { id: 'GND', step: 'under', bare: true, pts: [[13, 19], [31.3, 19.5]], note: 'Bare ground wire' } ]
```

`pts` are `[x, z]` in top-view grid units; decimals and positions slightly off the grid are fine. `bare: true` draws thin bare wire; otherwise `color` (default yellow) insulated wire.

## 11. Custom parts

When no built-in type fits, define one in the project file:

```js
customParts: {
  sensorcan: {
    title: p => p.id + ' · gas sensor', name: () => 'MQ-2 gas sensor', y: 4.6,           // y: label height in grid units
    footprint: (p, h) => ({ t: 'c', cx: 36, cy: 5, r: 1.9 }),                          // or { t: 'r', x0, x1, y0, y1 }; h has rect, alongRect, pinsBox
    build: (ctx, p) => {                                                             // runs in the browser only
      const b = new ctx.B(), can = ctx.phong('#b9bec6', '#ffffff', 60);
      b.cyl(can, 1.8, 3.2, 36, 2.2, 5, 28);                                          // material, radius, height, x, y, z, segments
      p.pins.forEach(q => b.tube(ctx.M.silver, [ctx.V(q.c, -1.1, q.r), ctx.V(q.c, .6, q.r)], .1));
      return b.group();
    }
  }
}
// and in parts:
parts.push(P.custom({ id: 'S1', type: 'sensorcan', step: 'sensor', pins: [{ at: [35, 4], net: '5V', name: '+' }, …], opts: { … } }));
```

`build` returns a `THREE.Group` in **board coordinates**: x = column, z = row, y = up, in grid units (2.54 mm). The board's top face is y = 0; leads end at about y = −1.1.

`ctx` gives you: `THREE`; `B` (the shape batcher); `M` (shared materials: `silver`, `gold`, `brass`, `black`, `dark`, `ic`, `white`, `alu`, `blue`, `red`, `green`, `solder`); `std(hex, opts)` and `phong(hex, specularHex, shininess)` to make materials; `tex(w, h, draw)` for a canvas texture; `V(x, y, z)`; `placeX(group, pinA, pinB)` to position a group built around the origin onto two holes; `bChip(n, text, yBottom, legEnd, rowSpacing)`; `PITCH`.

`B` methods, all taking a material first: `box(m, w, h, d, x, y, z)`, `cyl(m, r, h, x, y, z, segments, rTop)`, `sph(m, r, x, y, z, sx, sy, sz)`, `tube(m, [points], radius)` for leads, `rod(m, a, b, r)`, `add(geometry, m, matrix)`, then `group()`. Shapes with the same material are merged into one mesh, so reuse materials.

Model at the level of the built-in parts: the right outline, size, colour and the one marking that tells the builder which way round it goes. Look at `examples/part-zoo` for what that level is. Then add the part to a copy of the part zoo or render it alone to check it.

## 12. Helpers reference

| Helper | Returns |
|---|---|
| `CM.grid(cols, rows)` | `{ hole(c, r) → 'F-5', H(c, r) → hole chip HTML, rowL(r) }` |
| `CM.resistor('4.7k')` | `{ label: '4.7 kΩ', bands: ['yellow', 'violet', 'red'], hex: [...] }` |
| `CM.frame(pin1, dir, n, width)` | Pin positions of a dual-row part: `{ pins: [{ c, r, num }], cx, cz, … }` |
| `CM.cutMM(path)` | Cut length in mm of a flat wire |
| `CM.gridLen(path)` | Path length in grid units |
| `CM.footprint(part)` | The area the checker uses for a part |

### Battery snap preview

Trusted JavaScript projects can include an extra `{ id: 'BAT', type: 'batteryclip', step: 'power', pos: [30, 10] }`. This draws a nominal 26 × 16 mm insulated 9 V snap with 12.7 mm terminal centres and loose red/black stripped leads. It is a visual extra, not an electrical connection; connect the circuit in the project netlist separately. The JSON v1 format does not support this extra.

### Viewer rendering quality

The viewer selects a low-cost tier for software GPUs, limited texture support, or screens at most 600 CSS pixels wide with DPR at least 2. It also downgrades when more than 60% of the first 30–45 actively rendered frame intervals exceed 32 ms. Idle and hidden periods do not count. This tier caps DPR at 1, removes dynamic shadow maps and LED clearcoat, and starts with flat instanced pads; inexpensive contact shading remains. The standard tier caps DPR at 2 and uses beveled pads and cached shadow maps.

Set `window.CBM_OPTIONS = { quality: 'high' }` before loading the engine, or use `?quality=high` / `?quality=low`, to override automatic selection for comparison. These options affect rendering only; they do not change the project, steps or motion preferences.
