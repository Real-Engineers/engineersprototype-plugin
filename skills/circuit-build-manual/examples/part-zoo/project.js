/* Example project: one of every built-in part type, a top-side flat wire, a generic off-board module and a custom part.
   It is a rendering test, not a useful circuit. Build it and look at it after changing the engine, or to see what a part looks like. */
function buildProject() {
  const P = CM.P, parts = [], bridges = [];
  // row 1: passives
  parts.push(P.res({ id: 'R1', step: 'passives', value: '220', from: [1, 1], to: [5, 1] }));
  parts.push(P.res({ id: 'R2', step: 'passives', value: '4.7k', body: 'blue', from: [7, 1], to: [11, 1] }));
  parts.push(P.res({ id: 'R3', step: 'passives', value: '1M', from: [13, 1], to: [14, 1], info: 'One hole apart, so it stands upright.' }));
  parts.push(P.diode({ id: 'D1', step: 'passives', value: '1N4007', anode: [16, 1], cathode: [20, 1] }));
  parts.push(P.cap({ id: 'C1', step: 'passives', value: '0.1 µF', from: [22, 1], to: [24, 1] }));
  parts.push(P.ecap({ id: 'C2', step: 'passives', value: '470 µF', dia: 8, height: 12, plus: [27, 1], minus: [28, 1] }));
  parts.push(P.ecap({ id: 'C3', step: 'passives', value: '10 µF', plus: [31, 1], minus: [32, 1] }));
  parts.push(P.crystal({ id: 'X1', step: 'passives', value: '16 MHz', from: [35, 1], to: [37, 1] }));
  // row 2: semiconductors and indicators
  parts.push(P.led({ id: 'LED1', step: 'active', color: 'red', size: 5, anode: [1, 5], cathode: [2, 5] }));
  parts.push(P.led({ id: 'LED2', step: 'active', color: 'green', size: 3, anode: [4, 5], cathode: [5, 5] }));
  parts.push(P.led({ id: 'LED3', step: 'active', color: 'blue', size: 5, anode: [7, 5], cathode: [8, 5] }));
  parts.push(P.to92({ id: 'Q1', step: 'active', value: 'BC547', pins: [[11, 5], [12, 5], [13, 5]], names: ['C', 'B', 'E'] }));
  parts.push(P.to220({ id: 'U3', step: 'active', value: '7805', pins: [[16, 5], [17, 5], [18, 5]], names: ['IN', 'GND', 'OUT'] }));
  parts.push(P.buzzer({ id: 'BZ1', step: 'active', value: '5 V active', plus: [22, 5], minus: [25, 5] }));
  parts.push(P.trimpot({ id: 'RV1', step: 'active', value: '10k', pins: [[29, 5], [30, 5], [31, 5]] }));
  parts.push(P.custom({ id: 'S9', type: 'sensorcan', step: 'active', pins: [{ at: [35, 4], name: '+' }, { at: [37, 4], name: 'out' }, { at: [36, 6], name: '−' }], opts: { color: '#c9a227' }, info: 'A custom part defined in this project file.' }));
  // row 3: sockets and chips
  parts.push(P.dip({ id: 'U1', step: 'ics', n: 14, pin1: [1, 10], dir: 'down', socket: true, nets: {} }));
  parts.push(P.dip({ id: 'U2', step: 'ics', n: 8, pin1: [7, 13], dir: 'right', socket: false, value: 'NE555', nets: {} }));
  parts.push(P.dip({ id: 'U4', step: 'ics', n: 28, pin1: [13, 9], dir: 'down', wide: true, socket: true, chip: 'AT28C64', nets: {} }));
  parts.push(P.zif({ id: 'ZIF', step: 'ics', n: 16, pin1: [26, 14], dir: 'right', nets: {} }));
  parts.push(P.chip({ id: 'IC1', step: 'chips', into: 'U1', chipLabel: '74HC00' }));
  parts.push(P.chip({ id: 'IC2', step: 'chips', into: 'ZIF', n: 14, offset: 0, chipLabel: '74LS08' }));
  // row 4: switches and connectors
  parts.push(P.tact({ id: 'SW1', step: 'conn', at: [1, 24], cap: '#ff3d9a' }));
  parts.push(P.tact({ id: 'SW2', step: 'conn', at: [6, 23], vertical: true }));
  parts.push(P.slide({ id: 'SW3', step: 'conn', pins: [[10, 25], [11, 25], [12, 25]] }));
  parts.push(P.header({ id: 'J1', step: 'conn', kind: 'female', from: [15, 25], n: 6, dir: 'right', nets: ['SIG', 'P2', 'P3', 'P4', 'P5', 'P6'], names: ['SIG', '2', '3', '4', '5', '6'] }));
  parts.push(P.header({ id: 'J2', step: 'conn', kind: 'male', from: [23, 23], n: 4, dir: 'down', nets: ['SIG', 'M2', 'M3', 'M4'], names: ['SIG', '2', '3', '4'] }));
  parts.push(P.terminal({ id: 'J3', step: 'conn', from: [27, 25], n: 3, dir: 'right', names: ['+', 'S', '−'] }));
  const wires = [P.wire({ id: 'W1', step: 'wire', net: 'SIG', color: '#f2c21a', path: [[15, 26], [15, 27], [22, 27], [22, 23]], info: 'A flat wire with two bends' })];
  bridges.push({ a: [15, 25], b: [15, 26] }, { a: [22, 23], b: [23, 23] });
  const extras = [{ id: 'MOD', type: 'module', step: 'module', pos: [54, 13], size: [26, 48], color: '#1f4fa3', text: 'DEVKIT', label: 'devkit', title: 'Generic dev board', name: 'dev board',
    headers: [{ names: ['3V3', 'GND', 'IO1', 'IO2', 'IO3', 'IO4', 'IO5', 'IO6'], from: [1.9, 6], dir: 'z' }, { names: ['VIN', 'GND2', 'IO7', 'IO8', 'IO9', 'IO10', 'IO11', 'IO12'], from: [24.1, 6], dir: 'z' }],
    blocks: [{ size: [16, 3, 18], at: [13, 30], color: '#b9bec6' }, { size: [8, 3, 6], at: [13, 3], color: '#b9bec6' }] }];
  extras.push({ id: 'BAT', type: 'batteryclip', step: 'module', pos: [53, 35], label: '9 V snap' });
  const jumpers = [{ step: 'module', sig: 'SIG', from: { hole: [16, 25] }, to: { extra: 'MOD', pin: 'IO1' } }, { step: 'module', sig: 'GND', kind: 'F-M', from: { hole: [23, 24] }, to: { extra: 'MOD', pin: 'GND' } }];
  const steps = [
    { id: 'cover', phase: 'cover', title: 'Part zoo', say: '<p>Every built-in part type on one board, for checking how parts render.</p>' },
    { id: 'passives', phase: 'place', title: 'Passives', say: '<p>Flat and upright resistors, a diode, ceramic and electrolytic capacitors, a crystal. Parts here have no net names, so each pin counts as unconnected.</p>' },
    { id: 'active', phase: 'place', title: 'Semiconductors and indicators', say: '<p>LEDs in two sizes, TO-92 and TO-220 packages, a buzzer, a trimmer and one custom part.</p>' },
    { id: 'ics', phase: 'place', title: 'Sockets', say: '<p>A narrow socket, a soldered-in chip, a wide socket with its chip, and a ZIF socket.</p>' },
    { id: 'conn', phase: 'place', title: 'Switches and connectors', say: '<p>Buttons both ways round, a slide switch, female and male headers and a screw terminal.</p>' },
    { id: 'wire', phase: 'place', title: 'Flat wire', say: '<p>One insulated wire lying flat on the top side.</p>' },
    { id: 'solder', phase: 'solder', flip: true, title: 'Solder', say: '<p>{joints} joints and {bridges} bridges.</p>' },
    { id: 'chips', phase: 'finish', title: 'Insert the chips', say: '<p>Chips go into their sockets last.</p>', fx: { lever: { ZIF: 'closed' }, led: ['LED1', 'LED3'] } },
    { id: 'module', phase: 'finish', title: 'Off-board module', say: '<p>A generic module joined with jumpers.</p>', fx: { lever: { ZIF: 'closed' }, led: ['LED1', 'LED3'] } }
  ];
  return {
    meta: { id: 'part-zoo', title: 'Part zoo', brand: 'Part zoo', sub: 'every built-in part', description: 'A test board that shows every built-in part type of the circuit build manual engine.' },
    board: { cols: 40, rows: 29, style: 'blue' },
    steps, parts, wires, bridges, extras, jumpers, solder: { joints: 'solder' },
    customParts: {
      // A custom part: build() returns a THREE.Group in board coordinates (x = column, z = row, y up). footprint() is used by the checker.
      sensorcan: {
        title: p => p.id + ' · sensor can', name: () => 'sensor (custom part)', y: 4.6,
        footprint: (p, h) => ({ t: 'c', cx: 36, cy: 5, r: 1.9 }),
        build: (ctx, p) => { const b = new ctx.B(), can = ctx.phong(p.opts.color || '#b9bec6', '#ffffff', 60);
          b.cyl(can, 1.8, 3.2, 36, 2.2, 5, 28); b.cyl(ctx.M.dark, .8, .06, 36, 3.82, 5, 20);
          p.pins.forEach(q => b.tube(ctx.M.silver, [ctx.V(q.c, -1.1, q.r), ctx.V(q.c, .6, q.r)], .1));
          return b.group(); }
      }
    }
  };
}
