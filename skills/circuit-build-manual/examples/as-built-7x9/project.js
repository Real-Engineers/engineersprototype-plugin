/* Example project: an EXISTING hand-soldered board, modelled from two phone photos (top and underside).
   mode 'asbuilt' shows every part from the start; the steps become guided views instead of build steps, and electrical checks are skipped
   because positions and nets are estimates. Read it together with references/as-built-from-photos.md. */
function buildProject() {
  const P = CM.P, parts = [];
  const res = (id, step, from, to, info) => parts.push(P.res({ id, step, value: '?', body: 'blue', from, to, info, title: id + ' · resistor', name: 'resistor (value not readable in the photo)' }));

  parts.push(P.zif({ id: 'ZIF', step: 'socket', n: 18, pin1: [7, 25], dir: 'up', info: 'Lever toward the bottom edge, so socket pin 1 is the bottom-right pin. A 14-pin chip sits in the seven rows nearest the lever.' }));
  for (let k = 8; k <= 13; k++) res('R' + (k - 1), 'socket', [1, k + 11], [3, k + 11], 'Protection resistor in the row of chip pin ' + k + '.');
  for (let n = 1; n <= 6; n++) res('R' + n, 'socket', [9, 26 - n], [12, 26 - n], 'Protection resistor in the row of chip pin ' + n + '.');

  parts.push(P.header({ id: 'H_LEFT', step: 'headers', from: [0, 19], n: 7, dir: 'down', info: 'Top six pins line up with chip pins 8 to 13. The bottom pin sits in the chip pin 14 row, which the yellow wire feeds with +5V.' }));
  parts.push(P.header({ id: 'H_RIGHT', step: 'headers', from: [13, 19], n: 7, dir: 'down', info: 'The top pin sits in the chip pin 7 row, which is tied to the GND wire. The six below line up with chip pins 6 down to 1.' }));
  parts.push(P.header({ id: 'H_PWR', step: 'aux', from: [1, 0], n: 2, info: 'The underside shows one pin feeding the +5V wire. The second pin is most likely a spare +5V.' }));
  parts.push(P.header({ id: 'H_AUX', step: 'aux', from: [14, 0], n: 3, info: 'From the underside leads, left to right: green LED, red LED, buzzer.' }));
  parts.push(P.header({ id: 'H_BTN', step: 'aux', from: [29, 12], n: 2, dir: 'down', info: 'One pin is on the GND wire (W7). The other is most likely the button line.' }));

  res('RA', 'leds', [14, 4], [14, 8], 'Fed from the left pin of the 3-pin header. Most likely the green LED resistor.');
  res('RB', 'leds', [16, 4], [16, 8], 'Fed from the middle pin of the 3-pin header. Most likely the red LED resistor.');
  parts.push(P.led({ id: 'LED_G', step: 'leds', color: 'green', size: 5, anode: [13, 10], cathode: [13, 11], info: 'Green LED.' }));
  parts.push(P.led({ id: 'LED_R', step: 'leds', color: 'red', size: 5, anode: [18, 9], cathode: [18, 10], info: 'Red LED.' }));

  res('RC', 'buzzer', [19, 4], [19, 8], 'Shares the right pin of the 3-pin header with RD.');
  res('RD', 'buzzer', [21, 4], [21, 8], 'Shares the right pin of the 3-pin header with RC.');
  parts.push(P.to92({ id: 'Q1', step: 'buzzer', value: '2N7000', pins: [[24, 2], [25, 2], [26, 2]], info: 'Buzzer driver transistor.' }));
  parts.push(P.buzzer({ id: 'BZ1', step: 'buzzer', value: '5 V active', plus: [27, 4], minus: [27, 7], info: '5 V active buzzer.' }));

  [['SW1', 16], ['SW2', 20], ['SW3', 24]].forEach(([id, c]) => parts.push(P.tact({ id, step: 'buttons', at: [c, 15], info: 'Push button. Which function it has depends on the resistor it is wired to.' })));
  res('RE', 'buttons', [19, 12], [23, 12], 'Button ladder resistor.');
  res('RF', 'buttons', [19, 13], [23, 13], 'Button ladder resistor.');
  res('RG', 'buttons', [26, 10], [26, 14], 'Stands where the +5V wire (W4) ends, so it is most likely the pull-up.');
  parts.push(P.cap({ id: 'C1', step: 'buttons', value: '0.1 µF', from: [26, 9], to: [28, 9], info: 'Ceramic capacitor below the buzzer.' }));

  /* underside wires, traced from the mirrored underside photo, in TOP-VIEW grid units ([x, z], decimals allowed) */
  const under = [
    { id: 'W1', step: 'under', pts: [[1, 0], [0, 1.6], [-.7, 3]], note: '+5V. From the power header pin to the solder joint on the left edge.' },
    { id: 'W2', step: 'under', pts: [[-1.2, 6.2], [-1.5, 15], [-1.5, 24.8]], note: '+5V. Runs down the left edge from that joint to the socket corner.' },
    { id: 'W3', step: 'under', pts: [[-1.5, 25], [1, 25.4], [3.7, 25.2]], note: '+5V. From the corner to the bottom-left socket pin, which is chip pin 14.' },
    { id: 'W4', step: 'under', pts: [[-.2, 5.9], [5, 8.2], [10, 9.8], [17, 10.9], [24.5, 11.2]], note: '+5V. From the left-edge joint across the board to the upright resistor beside the buttons.' },
    { id: 'W5', step: 'under', pts: [[31, 19.6], [27, 14], [23, 8.1]], note: 'GND. From the right-edge joint up to a joint beside the buzzer driver.' },
    { id: 'W6', step: 'under', pts: [[31, 19.4], [25, 17], [19.3, 15.4]], note: 'GND. From the right-edge joint to a pin of the left button.' },
    { id: 'W7', step: 'under', pts: [[31.5, 19.6], [31, 16.5], [30, 13.4]], note: 'GND. From the right-edge joint to one pin of the 2-pin header beside the buttons.' },
    { id: 'W8', step: 'under', pts: [[8, 19], [10, 19], [12.6, 19]], note: 'GND. Link from chip pin 7 to the top pin of the right header.' },
    { id: 'GND', step: 'under', bare: true, pts: [[13, 19], [22, 19.2], [31.3, 19.5]], note: 'Bare GND wire from the right header along the chip pin 7 row to the joint on the right edge.' },
    { id: 'L1', step: 'under', bare: true, pts: [[14, 0], [14, 2], [14, 4]], note: 'Bare lead from the left pin of the 3-pin header to resistor RA.' },
    { id: 'L2', step: 'under', bare: true, pts: [[15, 0], [15.4, 2], [16, 4]], note: 'Bare lead from the middle pin of the 3-pin header to resistor RB.' },
    { id: 'L3', step: 'under', bare: true, pts: [[16, 0], [17, 2.2], [19, 4], [21, 4]], note: 'Bare lead from the right pin of the 3-pin header to resistors RC and RD together.' }
  ];

  const steps = [
    { id: 'cover', phase: 'cover', title: 'The board, as built',
      say: '<p>A 3D copy of a soldered tester, rebuilt from two photos: a 7 × 9 cm green board with the ZIF socket bottom-left, the buttons bottom-right and the buzzer top-right.</p><p>Part positions are estimated from the photos, so they can be a hole or two off. Step through the groups, then flip to the underside.</p>',
      tip: 'Tap any part or wire for a note on what it is.' },
    { id: 'socket', phase: 'top', title: 'Socket and protection resistors',
      say: '<p>The 18-pin ZIF stands upright with its lever at the bottom edge. Six resistors sit on each side, in the rows a 14-pin chip uses.</p><p>The left six start one row higher than the right six. That fits the wiring: the bottom-left pin is chip pin 14 (+5V) and the seventh pin up on the right is chip pin 7 (GND), and neither gets a resistor.</p>',
      tip: 'With the lever at the bottom, chip pin 1 goes in the bottom-right socket hole.' },
    { id: 'headers', phase: 'top', title: 'Signal headers',
      say: '<p>Two 7-pin female headers flank the socket. Each pin lines up with one row of the socket.</p><p><b>Left, top to bottom:</b> chip pins 8, 9, 10, 11, 12, 13, then +5V.</p><p><b>Right, top to bottom:</b> GND, then chip pins 6, 5, 4, 3, 2, 1.</p>' },
    { id: 'aux', phase: 'top', title: 'Power and control headers',
      say: '<p><b>Top-left, 2 pins:</b> one pin feeds the +5V wire.</p><p><b>Top, 3 pins:</b> left to right they lead to the green LED, the red LED and the buzzer.</p><p><b>Beside the buttons, 2 pins:</b> one is on GND. The other is most likely the button line.</p>' },
    { id: 'leds', phase: 'top', title: 'LEDs',
      say: '<p>The green LED sits left of the red one. Resistors RA and RB above them are fed from the left and middle pins of the 3-pin header.</p>',
      tip: 'RA to green and RB to red is the likely pairing from where the leads run. A 5 V jumper on each header pin confirms it.' },
    { id: 'buzzer', phase: 'top', title: 'Buzzer driver',
      say: '<p>The transistor and buzzer sit top-right. Resistors RC and RD are joined at the top to the right pin of the 3-pin header.</p>' },
    { id: 'buttons', phase: 'top', title: 'Buttons and ladder',
      say: '<p>Three buttons in a row, two resistors lying above them and one standing to the right. The +5V wire ends at the standing resistor, so that one is the pull-up.</p>' },
    { id: 'under', phase: 'wiring', tone: 'solder', flip: true, title: 'Underside wiring',
      say: '<p>Eight yellow wires and the bare wires that could be followed in the photo. Tap one for a note.</p><p><b>+5V:</b> W1 leaves the power header for a joint on the left edge. From there W2 and W3 run to chip pin 14, and W4 crosses to the pull-up resistor.</p><p><b>GND:</b> W8 and a bare wire run from chip pin 7 along its row to a joint on the right edge. W5, W6 and W7 fan out from it.</p>',
      tip: 'W4 and W5 cross near the buttons. Both are insulated, so that is fine as long as neither is nicked there.' },
    { id: 'check', phase: 'wiring', tone: 'solder', title: 'Check before power',
      say: '<p>Photos cannot prove a joint is good, so check with a multimeter on continuity:</p><p>1. No beep between the top-left header and the GND pin at the top of the right header.<br>2. Top-left header beeps to the bottom-left socket pin (+5V).<br>3. Each of the 12 signal header pins reads about 220 Ω to the socket pin in its row.</p>' },
    { id: 'hookup', phase: 'hookup', tone: 'finish', title: 'Jumpers to the Uno',
      say: '<p>The firmware only cares which Uno pin each signal reaches. Wire the jumpers as in the table.</p>',
      tables: [{ title: 'Jumper map', head: ['On the board', 'Signal', 'Uno'], mono: [2], rows: [
        ['Left header, pins 1–6 from the top', 'chip pins 8–13', 'D8 … D13'], ['Left header, bottom pin', '+5V row', 'no jumper'], ['Right header, top pin', 'GND', 'GND'],
        ['Right header, pins 2–7 from the top', 'chip pins 6–1', 'D7 … D2'], ['Top-left header', '+5V', '5V'], ['3-pin header, left to right', 'green, red, buzzer', 'A0, A1, A2'], ['Header by the buttons', 'button line', 'A3']] }] }
  ];

  return {
    meta: { id: 'as-built-7x9', title: 'IC tester as built', brand: 'IC tester', sub: 'as built · 7 × 9 cm',
      description: 'Interactive 3D model of a hand-soldered 14-pin 74-series IC tester on a 7 x 9 cm green perfboard, rebuilt from two photos of the real board. Step through nine views of the socket, headers, LEDs, buzzer and buttons, flip the board to see the wires underneath, and rotate, zoom and pan.' },
    mode: 'asbuilt',
    phases: { top: 'Top side', wiring: 'Wiring', hookup: 'Hook-up' },
    board: { cols: 31, rows: 26, widthMM: 90, heightMM: 70, style: 'green' },
    steps, parts, under
  };
}
