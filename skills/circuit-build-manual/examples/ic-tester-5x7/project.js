/* Example project: 14-pin 74-series IC tester on a 5 x 7 cm perfboard (24 x 18 holes).
   A complete "design and build" manual: no wires on the top side, two bare rails underneath, an Arduino Uno and an I2C LCD on jumpers.
   Read it together with references/project-format.md. Build it with:  node scripts/build.js examples/ic-tester-5x7/project.js */
function buildProject() {
  const G = CM.grid(24, 18), H = G.H, hole = G.hole, P = CM.P;
  const parts = [], bridges = [], links = [], jumpers = [];
  const br = (a, b) => bridges.push({ a, b });
  const link = (path, what, list) => links.push({ path, what, list });

  /* ---------- 18-pin ZIF: lever end toward the left edge, socket pin 1 at the bottom-left ---------- */
  const zifNets = {}; for (let n = 1; n <= 6; n++) zifNets[n] = 'Z' + n;            // chip pins 1-6
  zifNets[7] = 'GND'; zifNets[18] = '5V';                                         // chip pin 7 and chip pin 14
  for (let k = 8; k <= 13; k++) zifNets[k + 4] = 'Z' + k;                         // chip pins 8-13 sit on socket pins 12-17
  parts.push(P.zif({ id: 'ZIF', step: 'zif', n: 18, pin1: [3, 10], dir: 'right', nets: zifNets,
    info: 'Lever end toward the left edge. Socket pin 1 at ' + hole(3, 10) + ', pin 7 (GND) at ' + hole(9, 10) + ', pin 18 (+5V) at ' + hole(3, 7) + '. Pins 8 to 11 are not connected.' }));

  /* ---------- 12 protection resistors, each straight from a header pin to its socket pin ---------- */
  for (let k = 8; k <= 13; k++) { const c = 17 - k;
    parts.push(P.res({ id: 'R' + (k - 1), step: 'r-top', value: '220', from: [c, 1], to: [c, 5], nets: ['D' + k, 'Z' + k], info: 'Protects chip pin ' + k + ' (socket pin ' + (k + 4) + '), driven by Uno D' + k + '.' }));
    br([c, 0], [c, 1]); link([[c, 5], [c, 7]], 'R' + (k - 1) + ' lead to socket pin ' + (k + 4), false); }
  for (let n = 1; n <= 6; n++) { const c = n + 2;
    parts.push(P.res({ id: 'R' + n, step: 'r-bottom', value: '220', from: [c, 12], to: [c, 16], nets: ['Z' + n, 'D' + (n + 1)], info: 'Protects chip pin ' + n + ' (socket pin ' + n + '), driven by Uno D' + (n + 1) + '.' }));
    br([c, 16], [c, 17]); link([[c, 12], [c, 10]], 'R' + n + ' lead to socket pin ' + n, false); }

  /* ---------- headers (all female) ---------- */
  parts.push(P.header({ id: 'H_TOP', step: 'headers', kind: 'female', from: [2, 0], n: 8, dir: 'right', nets: ['5V', '5V', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], names: ['5V out', '5V', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8'], info: '+5V out for the LCD, +5V in from the Uno, then D13 down to D8.' }));
  parts.push(P.header({ id: 'H_BOT', step: 'headers', kind: 'female', from: [3, 17], n: 7, dir: 'right', nets: ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'GND'], names: ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'GND'], info: 'D2 to D7, then GND.' }));
  parts.push(P.header({ id: 'H_AUX', step: 'headers', kind: 'female', from: [13, 0], n: 3, dir: 'right', nets: ['A0', 'A1', 'A2'], names: ['A0', 'A1', 'A2'], info: 'A0 green LED, A1 red LED, A2 buzzer.' }));
  parts.push(P.header({ id: 'H_A3', step: 'headers', kind: 'female', from: [23, 11], n: 1, nets: ['A3'], names: ['A3'], info: 'Single pin for the button line (A3).' }));
  br([2, 0], [3, 0]);

  /* ---------- LEDs ---------- */
  parts.push(P.res({ id: 'R13', step: 'leds', value: '220', from: [13, 1], to: [13, 5], nets: ['A0', 'LGA'], info: 'Current limit for the green PASS LED.' }));
  parts.push(P.led({ id: 'LED_G', step: 'leds', color: 'green', size: 3, anode: [13, 6], cathode: [13, 7], nets: ['LGA', 'GND'], info: 'PASS. Long leg (anode) at ' + hole(13, 6) + '.' }));
  parts.push(P.res({ id: 'R14', step: 'leds', value: '220', from: [14, 1], to: [14, 5], nets: ['A1', 'LRA'], info: 'Current limit for the red FAIL LED.' }));
  parts.push(P.led({ id: 'LED_R', step: 'leds', color: 'red', size: 3, anode: [14, 8], cathode: [14, 9], nets: ['LRA', 'GND'], info: 'FAIL. Long leg (anode) at ' + hole(14, 8) + '.' }));
  br([13, 0], [13, 1]); br([14, 0], [14, 1]); br([13, 5], [13, 6]);
  link([[13, 7], [13, 9]], 'Green LED short leg to the GND rail'); link([[14, 5], [14, 8]], 'R14 lead to the red LED long leg');

  /* ---------- buzzer driver ---------- */
  parts.push(P.res({ id: 'R19', step: 'buzzer', value: '10k', from: [15, 1], to: [15, 5], nets: ['A2', 'GND'], info: 'Pull-down. Keeps the buzzer quiet while the Uno boots.' }));
  parts.push(P.res({ id: 'R18', step: 'buzzer', value: '1k', from: [16, 1], to: [16, 5], nets: ['A2', 'GATE'], info: 'Gate resistor for Q1.' }));
  parts.push(P.to92({ id: 'Q1', step: 'buzzer', value: '2N7000', pins: [[15, 6], [16, 6], [17, 6]], names: ['S', 'G', 'D'], nets: ['GND', 'GATE', 'BUZN'], info: 'Buzzer driver. Flat face toward the buttons, so the legs read S-G-D from left to right.' }));
  parts.push(P.buzzer({ id: 'BZ1', step: 'buzzer', value: '5 V active', plus: [21, 6], minus: [18, 6], nets: ['5V', 'BUZN'], info: 'The + pin goes to ' + hole(21, 6) + '.' }));
  br([15, 0], [15, 1]); br([15, 1], [16, 1]); br([15, 5], [15, 6]); br([16, 5], [16, 6]); br([17, 6], [18, 6]);
  link([[15, 6], [15, 9]], 'Q1 source leg to the GND rail');

  /* ---------- buttons, resistor ladder, decoupling ---------- */
  [['SW1', 12, 'S1A', 'AUTO'], ['SW2', 16, 'S2A', 'SELECT'], ['SW3', 20, 'A3', 'TEST']].forEach(([id, c, net, label]) =>
    parts.push(P.tact({ id, step: 'buttons', value: label, at: [c, 12], nets: [net, 'GND'], info: label + ' button. Top pin pair is the signal side, bottom pair is ground.' })));
  parts.push(P.res({ id: 'R16', step: 'buttons', value: '4.7k', from: [16, 11], to: [20, 11], nets: ['S2A', 'A3'], info: 'SELECT divider (A3 reads about 1.6 V).' }));
  parts.push(P.res({ id: 'R17', step: 'buttons', value: '10k', from: [15, 10], to: [20, 10], nets: ['S1A', 'A3'], info: 'AUTO divider (A3 reads about 2.5 V). Bend the leads five holes apart.' }));
  parts.push(P.res({ id: 'R15', step: 'buttons', value: '10k', from: [22, 7], to: [22, 11], nets: ['5V', 'A3'], info: 'Ladder pull-up. A3 idles at 5 V.' }));
  parts.push(P.cap({ id: 'C1', step: 'buttons', value: '0.1 µF', from: [23, 7], to: [23, 9], nets: ['5V', 'GND'], info: 'Decoupling capacitor (marked 104) across the +5V and GND rails.' }));
  br([16, 11], [16, 12]); br([20, 11], [20, 12]); br([20, 10], [20, 11]); br([22, 7], [23, 7]); br([22, 11], [23, 11]); br([23, 11], [23, 12]);
  link([[15, 10], [15, 12]], 'R17 lead to the AUTO button');

  /* ---------- the test chip, pushed into the ZIF in the last step ---------- */
  parts.push(P.chip({ id: 'IC', step: 'test', into: 'ZIF', n: 14, offset: 0, chipLabel: '74LS08', label: '74LS08', title: '74LS08 quad AND gate', name: '74LS08 test chip', info: 'A 14-pin chip sits at the lever end. Socket pins 8 to 11 stay empty.' }));

  /* ---------- bare rails on the solder side ---------- */
  const rails = [
    { id: 'RAIL5', net: '5V', step: 'rail-5v', color: '#e0463b', label: '+5V rail', paths: [[[3, 0], [3, 7]], [[3, 3], [23, 3], [23, 7]], [[21, 3], [21, 6]]] },
    { id: 'RAILG', net: 'GND', step: 'rail-gnd', color: '#3d4a5c', label: 'GND rail', paths: [[[9, 17], [9, 9], [23, 9]], [[9, 14], [23, 14]]] }
  ];

  /* ---------- off-board: LCD and Uno, joined by Dupont jumpers ---------- */
  const extras = [
    { id: 'LCD', type: 'lcd1602', step: 'lcd', pos: [48, -12], lines: ['IC TESTER READY', 'INSERT IC + TEST'], info: '1602 display with a PCF8574 backpack at 0x27 or 0x3F.' },
    { id: 'UNO', type: 'uno', step: 'uno', pos: [48, 12], info: 'D2 to D13 drive the socket. A0 green LED, A1 red LED, A2 buzzer, A3 buttons, A4/A5 LCD.' }
  ];
  jumpers.push({ step: 'lcd', sig: 'GND', kind: 'M-F', from: { extra: 'LCD', pin: 'GND' }, to: { extra: 'UNO', pin: 'GND2' } });
  jumpers.push({ step: 'lcd', sig: 'VCC', kind: 'M-F', from: { extra: 'LCD', pin: 'VCC' }, to: { hole: [2, 0] } });
  jumpers.push({ step: 'lcd', sig: 'SDA', kind: 'M-F', from: { extra: 'LCD', pin: 'SDA' }, to: { extra: 'UNO', pin: 'A4' } });
  jumpers.push({ step: 'lcd', sig: 'SCL', kind: 'M-F', from: { extra: 'LCD', pin: 'SCL' }, to: { extra: 'UNO', pin: 'A5' } });
  parts.filter(p => p.type === 'fhdr').forEach(p => p.pins.forEach(q => { if (q.name !== '5V out') jumpers.push({ step: 'uno', sig: q.n, from: { hole: [q.c, q.r] }, to: { extra: 'UNO', pin: q.n } }); }));

  const pinRows = []; for (let n = 1; n <= 6; n++) pinRows.push([n, n, 'D' + (n + 1), 'R' + n]); pinRows.push([7, 7, 'GND', '']);
  for (let k = 8; k <= 13; k++) pinRows.push([k, k + 4, 'D' + k, 'R' + (k - 1)]); pinRows.push([14, 18, '+5V', '']);
  const pinTable = { title: 'Pin map for the firmware', head: ['Chip pin', 'Socket pin', 'Uno', 'Resistor'], rows: pinRows, open: false, mono: [2] };
  const done = { lever: { ZIF: 'closed' }, led: ['LED_G'], lcd: { LCD: ['74LS08   14-PIN ', 'G1 G2 G3 G4 PASS'] } };

  const steps = [
    { id: 'cover', phase: 'cover', title: '74-series IC tester', tables: [pinTable],
      say: '<p>A 5 × 7 cm board that tests 14-pin 74-series chips straight from an Arduino Uno: an 18-pin ZIF socket, twelve protection resistors, two LEDs, a buzzer and three buttons.</p><p>17 steps: 8 to place parts, 6 to solder, 3 to finish. There are no wires on the board. Resistor leads and two bare rails underneath do all the routing.</p>',
      tip: 'Tap any part to see its value and the holes it uses. Tapping also pins the view to that part.' },
    { id: 'board', phase: 'place', title: 'Read the board',
      say: `<p>Lay the board copper side down, long edge toward you. Every hole has a name: row letter <b>A</b> to <b>R</b>, a dash, then column number <b>1</b> to <b>24</b>. ${H(0, 0)} is the far-left corner.</p><p>The dash keeps hole names apart from Uno pin names such as A3 or D13.</p><p>Pencil the coloured lines onto the top side. They show where the bare rails will run underneath: red is +5V, slate is GND.</p>`,
      tip: 'The usual 5 × 7 cm board has 18 × 24 holes. Count yours before you start.' },
    { id: 'zif', phase: 'place', title: 'ZIF test socket',
      say: `<p>Stand the lever upright and seat the 18-pin ZIF socket with the lever end toward the left edge. Its pins go in rows H and K, columns 4 to 12.</p><p>Socket pin 1 is ${H(3, 10)}, the bottom-left pin beside the lever.</p>`,
      tip: 'ZIF pins are wider than normal leads. If they will not go in, open those 18 holes slightly with a 1 mm drill bit.' },
    { id: 'r-top', phase: 'place', title: 'Top protection resistors',
      say: `<p>Six 220 Ω resistors lie above the socket, one per column from 5 to 10. Each has its leads in rows B and F, from ${H(4, 1)}–${H(4, 5)} across to ${H(9, 1)}–${H(9, 5)}.</p>`,
      tip: 'Bend the leads 10 mm apart (4 holes). 220 Ω reads red-red-brown.' },
    { id: 'r-bottom', phase: 'place', title: 'Bottom protection resistors',
      say: `<p>Six more 220 Ω resistors lie below the socket, one per column from 4 to 9. Leads in rows M and Q, from ${H(3, 12)}–${H(3, 16)} across to ${H(8, 12)}–${H(8, 16)}.</p>` },
    { id: 'headers', phase: 'place', title: 'Female headers',
      say: `<p>Cut four pieces from the female header strip.</p><p><b>H_TOP</b>, 8 pins, row A from ${H(2, 0)} to ${H(9, 0)}. <b>H_BOT</b>, 7 pins, row R from ${H(3, 17)} to ${H(9, 17)}. <b>H_AUX</b>, 3 pins, row A from ${H(13, 0)} to ${H(15, 0)}. <b>H_A3</b>, a single pin at ${H(23, 11)}.</p>`,
      tip: 'Cutting a strip destroys the pin you cut through, so cut one pin past the length you need and file the end flat.' },
    { id: 'leds', phase: 'place', title: 'PASS and FAIL LEDs',
      say: `<p>R13 (220 Ω) from ${H(13, 1)} to ${H(13, 5)}, then the green LED right below it: long leg at ${H(13, 6)}, short leg at ${H(13, 7)}.</p><p>R14 (220 Ω) from ${H(14, 1)} to ${H(14, 5)}. The red LED sits lower: long leg at ${H(14, 8)}, short leg at ${H(14, 9)}.</p>`,
      tip: 'The two-hole gap between R14 and the red LED is closed with a folded lead in step 11.' },
    { id: 'buzzer', phase: 'place', title: 'Buzzer driver',
      say: `<p>R19 (10 kΩ) from ${H(15, 1)} to ${H(15, 5)}. R18 (1 kΩ) from ${H(16, 1)} to ${H(16, 5)}.</p><p>Q1 (2N7000) stands at ${H(15, 6)}, ${H(16, 6)}, ${H(17, 6)} with its flat face toward the buttons. Buzzer: − pin at ${H(18, 6)}, + pin at ${H(21, 6)}.</p>`,
      tip: 'Facing the flat side, the 2N7000 legs read S-G-D from left to right. A BS170 is the other way round.' },
    { id: 'buttons', phase: 'place', title: 'Buttons, ladder and capacitor',
      say: `<p>Three buttons straddle rows M and O: AUTO in columns 13–16, SELECT in 17–20, TEST in 21–24.</p><p>R16 (4.7 kΩ) from ${H(16, 11)} to ${H(20, 11)}. R17 (10 kΩ) from ${H(15, 10)} to ${H(20, 10)}, bent five holes apart. R15 (10 kΩ) from ${H(22, 7)} to ${H(22, 11)}. C1 (marked 104) at ${H(23, 7)} and ${H(23, 9)}.</p>`,
      tip: 'Before flipping, splay each lead a little under the board, or tape the tall parts down, so nothing drops out.' },
    { id: 'joints', phase: 'solder', flip: true, title: 'Flip and solder every pin',
      say: '<p>Turn the board over its long edge. Solder each pin to its own pad: {joints} joints.</p><p>Do the ZIF socket and headers first while a book holds them flat. Leave resistor, LED and transistor leads long for now.</p>',
      tip: 'Heat pad and lead together for a second, feed solder, then lift. A good joint is a small shiny cone.' },
    { id: 'bridges', phase: 'solder', flip: true, title: 'Bridge the neighbours',
      say: '<p>Wherever two parts meet in neighbouring holes, join the two pads with a short solder bridge: {bridges} in all, shown glowing. Most join a header pin to its resistor.</p>',
      tip: 'If solder will not span the gap, lay a snipped lead offcut across the two pads and solder over it.' },
    { id: 'folds', phase: 'solder', flip: true, title: 'Fold the long leads',
      say: '<p>{folds} connections span more than one pad. Fold the lead flat along the board to its target and solder it there.</p><p>The 12 protection resistors each fold two holes to their socket pin. The table lists the other four.</p>',
      tip: 'Trim each lead only after its fold is soldered.' },
    { id: 'rail-5v', phase: 'solder', flip: true, title: '+5V rail',
      say: `<p>Lay bare tinned wire and solder it wherever it meets a pin or a bridged pad.</p><p><b>Feed:</b> ${H(3, 0)} straight down column 4 to socket pin 18 at ${H(3, 7)}.</p><p><b>Rail:</b> from ${H(3, 3)} right along row D to ${H(23, 3)}, then down to ${H(23, 7)}.</p><p><b>Buzzer spur:</b> ${H(21, 3)} down to ${H(21, 6)}.</p>`,
      tip: 'Stripped hookup wire works well. Tack one end, pull it straight, then solder along it. Colour is only for the diagram.' },
    { id: 'rail-gnd', phase: 'solder', flip: true, title: 'GND rail',
      say: `<p><b>Trunk:</b> from ${H(9, 17)} up column 10, through socket pin 7 at ${H(9, 10)}, to ${H(9, 9)}. Then right along row J to ${H(23, 9)}.</p><p><b>Button rail:</b> along row O from ${H(9, 14)} to ${H(23, 14)}.</p>`,
      tip: 'Row J runs between the two rows of socket pins. Keep that wire straight and clear of the pins on either side.' },
    { id: 'check', phase: 'solder', flip: true, title: 'Trim and check',
      say: '<p>Trim every lead flush. Then check with a multimeter before any power goes on:</p><p>No beep between +5V and GND. About 220 Ω from each D pin on the headers to its socket pin. About 10 kΩ from the A3 pin to +5V.</p>' },
    { id: 'lcd', phase: 'finish', title: 'Connect the LCD',
      say: `<p>Turn the board face up. Four male-to-female jumpers, female ends on the LCD backpack pins:</p><p>VCC to the board at ${H(2, 0)}. GND to a GND pin on the Uno. SDA to Uno A4. SCL to Uno A5.</p>`,
      tip: 'Turn the blue trimmer on the backpack if the text is too faint.' },
    { id: 'uno', phase: 'finish', title: 'Connect the Uno',
      say: '<p>Eighteen male-to-male jumpers from the four headers to the Arduino Uno. The table gives each one.</p>',
      tip: 'D0 and D1 stay empty so USB upload and the Serial Monitor keep working.' },
    { id: 'test', phase: 'finish', title: 'Test a chip', fx: done, tables: [pinTable],
      say: `<p>Lift the lever. Drop in a 74LS08 with its notch toward the lever and pin 1 in ${H(3, 10)}, then press the lever down and press TEST.</p><p>A 14-pin chip fills the seven positions nearest the lever. The four holes at the far end stay empty.</p>`,
      tip: 'On A3 the buttons read about 2.5 V for AUTO, 1.6 V for SELECT and 0 V for TEST. Idle is 5 V.' }
  ];

  return {
    meta: { id: 'ic-tester-5x7', title: 'IC tester build manual', brand: 'IC tester', sub: '14-pin · 5 × 7 cm',
      description: 'Interactive 3D assembly manual for a 14-pin 74-series logic IC tester built on a 5 x 7 cm perfboard with an Arduino Uno, an 18-pin ZIF socket and an I2C LCD. Step through 17 numbered build steps like a brick-set instruction booklet, jump to any step, and rotate, zoom and pan the board. Tap a part to see its value and hole positions; soldering steps show the underside with joints, bridges, folded leads and bare rails.' },
    mode: 'build',
    board: { cols: 24, rows: 18, widthMM: 70, heightMM: 50, style: 'phenolic' },
    steps, parts, wires: [], bridges, links, rails, extras, jumpers,
    solder: { joints: 'joints', bridges: 'bridges', folds: 'folds' }
  };
}
