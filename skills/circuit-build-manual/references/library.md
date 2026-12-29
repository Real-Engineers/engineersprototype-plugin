# Starter electronics library

The local pack contains three boards, 40 component and module variants, six patterns and 23 editable [project JSON v1](project-json.md) builds. It runs without an account or MCP client. Each example has a reference record with expected behaviour and open review questions.

## Inspect the pack

Use Node.js 22 and run `npm ci` in the skill directory. The records are drafts. Default search returns reviewed records only, so use `--drafts` to inspect the starter pack.

```sh
node scripts/library.js search --drafts
node scripts/library.js search "0.1 uF" --drafts
node scripts/library.js get P07@2 --drafts
node scripts/library.js get W02@1 --drafts
node scripts/library.js rebuild B01@3 --drafts
node scripts/library.js rebuild B06@1 --drafts
node scripts/verify.js examples/ic-tester-5x7/feedback.json --map --nets
node scripts/verify.js examples/555-blinker/revision-3.json --map --nets
node scripts/build.js examples/555-blinker/revision-3.json --inline-three --out dist
```

Open `dist/index.html`. The rebuild command returns the editable project in `build.project`, the regenerated parts list in `report.bom`, findings, and one row per pin in `pins`. The chip inherits the socket contacts. Its eight leads add no solder joints. The board, external battery, tools, consumables and wire lengths are separate from the nine placed items.

## Select and place a variant

Use the stable ID together with the returned revision. Exact IDs and order codes rank first, followed by aliases and text matches. P04 accepts 104, 0.1 µF and 100 nF. P07 is the timer and P08 is its socket. The sourced lead pitch is in millimetres. A span counts intervals between hole centres. For example, the axial bodies use four intervals, or 10.16 mm. For header searches, include the row size and connector gender, for example `1 × 7 female header`. A conflicting pin count or gender excludes that strip.

A part detail includes the source, date, identification cues, named pins, internal joins, body dimensions, placement assumptions and a `sample`. A reviewed part can include a placement only from an available reviewed build. If none is available, the sample contains just the part ID and revision. Copying a sample into another board requires new holes, step references and net assignments. Only use compatible sockets. A successful check covers the model and the declared connections. Check the actual drill, fit, pin order and ratings independently.

| Build | Editable example | What to inspect |
| --- | --- | --- |
| B01@3 | [555 blinker](../examples/555-blinker/revision-3.json) | Timing pins 2 and 6, battery polarity |
| B02@1 | [Power indicator](../examples/power-indicator/project.json) | Series resistance, LED polarity |
| B03@1 | [Button lights](../examples/button-lights/project.json) | Separate switched branches |
| B04@2 | [555 one-shot](../examples/555-one-shot/revision-2.json) | Trigger on 2, timing on 6 and 7 |
| B05@1 | [Buzzer driver](../examples/buzzer-driver/project.json) | Compare the [9 mm edit](../examples/buzzer-driver/small-buzzer.json) with the 12 mm original |
| B06@1 | [Nano traffic light](../examples/nano-traffic-light/project.json) | Two parallel headers, D2–D5 and common ground |
| B07@1 | [Uno LCD counter](../examples/uno-lcd-counter/project.json) | Three header leads and four display leads |
| B08@2 | [Buffered 74LS08 tester](../examples/ic-tester-5x7/buffered.json) | Build the [74HCT125 adapter](../examples/ic-tester-5x7/adapter.json) and compare the [buffered buzzer edit](../examples/ic-tester-5x7/buffered-feedback.json) |
| B09@1 | [555 alternating flasher](../examples/555-alternating-flasher/project.json) | Two LEDs on opposite sides of output pin 3 |
| B10@1 | [DC polarity indicator](../examples/dc-polarity-indicator/project.json) | Antiparallel LEDs on 5 V |
| B11@1 | [Push-to-light with fade-out](../examples/push-to-light/project.json) | 2N7000 gate held by a capacitor |
| B12@1 | [555 memory lamp](../examples/555-memory-lamp/project.json) | Set on 2, reset on 6 |
| B13@1 | [555 flasher with pause](../examples/555-pause-flasher/project.json) | Reset pin 4 pulled low by the button |
| B14@1 | [Both buttons light](../examples/both-buttons-light/project.json) | Two switches in series |
| B15@1 | [Either button lights](../examples/either-button-light/project.json) | Two switches in parallel |
| B16@1 | [555 intermittent beeper](../examples/intermittent-beeper/project.json) | Buzzer switched from the discharge pin |
| B17@1 | [Warm and cool indicator](../examples/warm-cool-indicator/project.json) | LM393P in the eight-pin socket, trimpot setting |
| B18@1 | [Drawer alarm](../examples/drawer-alarm/project.json) | Protection diode, buzzer damping with D2 and R4 |
| B19@1 | [555 slow beacon](../examples/slow-beacon/project.json) | Timing diode direction, 100 µF capacitor polarity |
| B20@1 | [Heads or tails](../examples/heads-or-tails/project.json) | LM393P oscillator that holds its last state |
| B21@1 | [One-button lamp](../examples/one-button-lamp/project.json) | Timer bias taken from control pin 5, 10 µF capacitor polarity |
| B22@1 | [Quick-draw game](../examples/quick-draw/project.json) | Each transistor feeds the other player’s button |
| B23@1 | [Opened-box telltale](../examples/box-telltale/project.json) | Both LM393P outputs joined on one net, sensor and 100 µF polarity |

B06–B08 cover assembly only. Each reference lists firmware prerequisites. T03 corresponds to the separate [estimated photo example](../examples/as-built-7x9/project.js).

P32 includes the build for the B08 sense adapter. The historical B08@1 and its edit are available in the original catalogue snapshot. Rebuild the original with `node scripts/library.js rebuild B08@1 --drafts --snapshot=starter-2026-12-20`.

B01@3 and B04@2 correct the check before power. The earlier text missed solder bridges that can damage the timer. The circuits and layouts are unchanged. B01@2 and B04@1 stay pinned for saved copies and older snapshots. Request one by its exact revision, for example `node scripts/library.js rebuild B04@1 --drafts`. Search returns the corrected revisions only.

## Use a pattern

[W03–W06](../library/starter-patterns.json) demonstrate a button, one-shot network, low-side buzzer driver and paired Nano headers. W04 creates the socket before its timer. W06 creates both header rows before assigning the module hosts. The insertion result includes the resolved `nets` map. If existing rails occupy a private net name, explicitly reroute or rebind them to the allocated name and check again. Inserting a pattern into a B02–B23 example retains the original circuit checks. If the new wiring intentionally changes the circuit, use a new independent design and review its netlist.

W01 adds the terminal and bypass capacitor. Bind `supply` and `return`, position the capacitor near the device, then route both nets. W02 adds an LED, a series resistor, a private net and a bridge. Bind `signal` and `return`. The anode and first resistor lead need adjacent holes. A pattern's `example` shows the placements and bindings used by B01.

This example exercises insertion against existing power and output routes. Run it in the skill directory.

```js
const { createLibrary } = require('./scripts/library');
const library = createLibrary();
const options = { drafts: true };
const input = library.get('B01', { revision: 2, ...options }).project;
const pattern = library.get('W02', { revision: 1, ...options });

// Remove this instance and its one internal bridge from the editable copy.
input.parts = input.parts.filter((p) => !['R3', 'LED1'].includes(p.id));
input.bridges = input.bridges.filter(([a, b]) => !(a === 'I-3' && b === 'I-4'));
const { candidate, instances, report } = library.insertPattern(
  input, { id: 'W02', revision: 1 }, pattern.example, options,
);
console.log(instances, report.status, report.errors);
```

The operation allocates free IDs and a fresh internal net, preserves existing routes, increments the candidate revision and runs the full checker. It requires exactly the named ports and roles. The caller supplies placements with `step`, `holes` and, for an anchor, `dir`. Put any external routing edits in the working copy. Missing bindings or an unavailable pattern throw an error. For layout conflicts, inspect `report.errors`, amend the candidate and run `checkProject` again. Keep the input until the candidate passes. Check the instructional prose and intended circuit after each edit.

## Review and reproducibility

`readSnapshot()` returns a detached copy of `starter-2026-12-30`. Use `readSnapshot('starter-2026-12-29')` for the 19-build catalogue, `readSnapshot('starter-2026-12-25')` for the 16-build catalogue, `readSnapshot('starter-2026-12-22')` for the eight-build catalogue, `readSnapshot('starter-2026-12-20')` for the original tester or `readSnapshot('blinker-2026-12-20')` for the first batch. Pass the result to `createLibrary(snapshot)`. The local checker also resolves pinned revision 1 board and part models from [the original pack](../scripts/records.json). They stay out of search. A missing revision fails explicitly.

A reviewed record needs a reviewer, date, matching revision, evidence and a scope containing `dimensions`, `pattern` or `circuit` as applicable. The circuit reviewer must be independent of the preparer. Dependencies must also be available. Mark a withdrawn record with a reason and use `library.affectedBuilds(id, revision)` to find affected references. Withdrawal blocks resolution of that record for a new manual. A remix never inherits circuit review or physical test evidence.

Record the circuit author in `review.preparedBy`. Use `library.dependencies(id)` to inspect pinned dependencies, including a module's own board and parts. Impact searches also trace optional worked edits. Withdrawing an alternate part leaves the original available if it has no dependency on that part.

In the source repository, run `npm test`, `npm run test:offline` and `npm run test:viewer`. Set `CHROME` to the Chrome executable if needed. The browser checks produce local images under `../.work/`. Tests and review images are outside the installed skill.
