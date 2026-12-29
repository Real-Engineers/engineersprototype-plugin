'use strict';

// Independent electrical specifications for starter copies. No routing coordinates
// or project data are inputs here. Names on external connectors are meaningful.
// Each row gives accepted variants, followed by nets in physical pin order.
const power = { J1: 'P09 GND VCC' };
const driver = { Q1: 'P15 GND GATE BUZN' };
const modules = { LCD: 'P22', UNO: 'P21' };
const display = ['LCD.GND UNO.GND2', 'LCD.SDA UNO.A4', 'LCD.SCL UNO.A5'];
const digital = Array.from({ length: 12 }, (_, i) => 'D' + (i + 2));
const profiles = {
  B02: { ...power, R1: 'P03 VCC LIGHT', LED1: 'P06 LIGHT GND' },
  B03: {
    ...power,
    SW1: 'P14 VCC VCC SW1 SW1',
    SW2: 'P14 VCC VCC SW2 SW2',
    R1: 'P03 SW1 L1',
    R2: 'P03 SW2 L2',
    LED1: 'P06 L1 GND',
    LED2: 'P13 L2 GND',
  },
  B04: {
    ...power,
    X1: 'P08 GND TRIG OUT VCC - TIME TIME VCC',
    U1: 'P07',
    R1: 'P01 MID TIME',
    R2: 'P02 VCC MID',
    R3: 'P03 OUT LAMP',
    R4: 'P12 TRIG VCC',
    C1: 'P05 TIME GND',
    C2: 'P04 VCC GND',
    LED1: 'P06 LAMP GND',
    SW1: 'P14 TRIG TRIG GND GND',
  },
  B05: {
    ...power,
    ...driver,
    R1: 'P01 SW GATE',
    R2: 'P12 GND GATE',
    SW1: 'P14 VCC VCC SW SW',
    BZ1: 'P16|P17 VCC BUZN',
  },
  B06: {
    R1: 'P10 D2 L1',
    R2: 'P10 D3 L2',
    R3: 'P10 D4 L3',
    LED1: 'P06 L1 GND',
    LED2: 'P18 L2 GND',
    LED3: 'P13 L3 GND',
    SW1: 'P14 GND GND D5 D5',
    HA: 'P20 - - - - - - - D5 D4 D3 D2 GND - - -',
    HB: 'P20 - - - - - - - - - - - - - - -',
    MCU: 'P19',
  },
  B07: { ...modules, SW1: 'P14 D2 D2 GND GND', SW2: 'P14 D3 D3 GND GND', H1: 'P23 D2 GND D3' },
  B08: {
    ...modules,
    ...driver,
    ZIF: 'P26 Z1 Z2 Z3 Z4 Z5 Z6 GND - - - - Z8 Z9 Z10 Z11 Z12 Z13 5V',
    IC: 'P27',
    H_TOP: 'P30 5V 5V D13 D12 D11 D10 D9 D8',
    H_BOT: 'P29 D2 D3 D4 D5 D6 D7 GND',
    H_AUX: 'P23 A0 A1 A2',
    H_A3: 'P28 A3',
    R13: 'P10 A0 LGA',
    LED_G: 'P25|P13 LGA GND',
    R14: 'P10 A1 LRA',
    LED_R: 'P24|P06 LRA GND',
    R19: 'P12 A2 GND',
    R18: 'P01 A2 GATE',
    BZ1: 'P16|P17 5V BUZN',
    SW1: 'P14 S1A S1A GND GND',
    SW2: 'P14 S2A S2A GND GND',
    SW3: 'P14 A3 A3 GND GND',
    R16: 'P11 S2A A3',
    R17: 'P12 S1A A3',
    R15: 'P12 5V A3',
    C1: 'P04 5V GND',
  },
  B09: {
    ...power,
    X1: 'P08 GND TIMING OUT VCC - TIMING DISCHARGE VCC',
    U1: 'P07',
    R1: 'P01 VCC DISCHARGE',
    R2: 'P02 TIMING DISCHARGE',
    R3: 'P03 L1 OUT',
    R4: 'P03 L2 OUT',
    C1: 'P05 TIMING GND',
    C2: 'P04 VCC GND',
    LED1: 'P06 L1 GND',
    LED2: 'P13 VCC L2',
  },
  B10: { ...power, R1: 'P01 VCC LIGHT', LED1: 'P13 LIGHT GND', LED2: 'P06 GND LIGHT' },
  B11: {
    ...power,
    SW1: 'P14 VCC VCC PUSH PUSH',
    R1: 'P10 PUSH GATE',
    C1: 'P05 GATE GND',
    R2: 'P02 GATE MID',
    R3: 'P02 MID GND',
    Q1: 'P15 GND GATE DRAIN',
    R4: 'P03 LAMP VCC',
    LED1: 'P06 LAMP DRAIN',
  },
  B12: {
    ...power,
    X1: 'P08 GND SET OUT CLEAR CONTROL GND - VCC',
    U1: 'P07',
    R1: 'P01 VCC SET',
    R2: 'P01 VCC CLEAR',
    R3: 'P03 LAMP OUT',
    LED1: 'P06 LAMP GND',
    C1: 'P04 VCC GND',
    C2: 'P04 CONTROL GND',
    SW1: 'P14 GND GND SET SET',
    SW2: 'P14 CLEAR CLEAR GND GND',
  },
  B13: {
    ...power,
    X1: 'P08 GND TIMING OUT RUN CONTROL TIMING DISCHARGE VCC',
    U1: 'P07',
    R1: 'P01 VCC DISCHARGE',
    R2: 'P02 TIMING DISCHARGE',
    R3: 'P03 LAMP OUT',
    R4: 'P01 VCC RUN',
    C1: 'P05 TIMING GND',
    C2: 'P04 VCC GND',
    C3: 'P04 CONTROL GND',
    LED1: 'P06 LAMP GND',
    SW1: 'P14 RUN RUN GND GND',
  },
  B14: {
    ...power,
    R1: 'P03 VCC FEED',
    SW1: 'P14 MID MID FEED FEED',
    SW2: 'P14 MID MID LAMP LAMP',
    LED1: 'P06 LAMP GND',
  },
  B15: {
    ...power,
    R1: 'P03 VCC FEED',
    SW1: 'P14 LAMP LAMP FEED FEED',
    SW2: 'P14 LAMP LAMP FEED FEED',
    LED1: 'P06 LAMP GND',
  },
  B16: {
    ...power,
    X1: 'P08 GND TIMING OUT VCC CTRL TIMING DISCHARGE VCC',
    U1: 'P07',
    R1: 'P01 VCC DISCHARGE',
    R2: 'P02 TIMING DISCHARGE',
    R3: 'P03 LAMP OUT',
    R4: 'P10 VCC BUZN',
    C1: 'P05 TIMING GND',
    C2: 'P04 VCC GND',
    C3: 'P04 CTRL GND',
    LED1: 'P06 LAMP GND',
    Q1: 'P15 GND DISCHARGE BUZN',
    BZ1: 'P16|P17 VCC BUZN',
  },
  B17: {
    ...power,
    D1: 'P58 VCC RAIL',
    X1: 'P08 HOT REF SENSE GND REF SENSE COOL RAIL',
    U1: 'P63',
    R1: 'P12 RAIL SENSE',
    TH1: 'P61 SENSE GND',
    RV1: 'P34 GND REF RAIL',
    C1: 'P04 RAIL GND',
    R2: 'P01 RAIL L1',
    LED1: 'P06 L1 HOT',
    R3: 'P01 RAIL L2',
    LED2: 'P13 L2 COOL',
  },
  B18: {
    ...power,
    D1: 'P58 VCC RAIL',
    R1: 'P02 RAIL MID',
    R2: 'P02 MID BASE',
    PT1: 'P60 BASE GND',
    Q2: 'P59 GND BASE GATE',
    R3: 'P12 RAIL GATE',
    Q1: 'P15 GND GATE BUZN',
    BZ1: 'P16|P17 RAIL BUZN',
    D2: 'P57 BUZN DAMP',
    R4: 'P10 DAMP RAIL',
  },
  B19: {
    ...power,
    X1: 'P08 GND TIMING OUT VCC CTRL TIMING DISCHARGE VCC',
    U1: 'P07',
    R1: 'P11 VCC DISCHARGE',
    R4: 'P10 DISCHARGE FILL',
    D1: 'P57 FILL TIMING',
    R2: 'P02 TIMING DISCHARGE',
    C1: 'P62 TIMING GND',
    C2: 'P04 VCC GND',
    C3: 'P04 CTRL GND',
    R3: 'P03 LAMP OUT',
    LED1: 'P06 LAMP GND',
  },
  B20: {
    ...power,
    D1: 'P58 VCC RAIL',
    X1: 'P08 TAILS RAMP REF GND RAMP REF HEADS RAIL',
    U1: 'P63',
    R1: 'P12 RAIL MIDDLE',
    R2: 'P11 MIDDLE GND',
    R3: 'P12 MIDDLE REF',
    R4: 'P02 REF TAILS',
    R5: 'P02 MIDDLE RAMP',
    R6: 'P11 TAILS TOSS',
    R7: 'P11 RAIL TAILS',
    R8: 'P01 RAIL L1',
    LED1: 'P06 L1 TAILS',
    R9: 'P01 RAIL L2',
    LED2: 'P13 L2 HEADS',
    C1: 'P04 RAMP GND',
    C2: 'P04 RAIL GND',
    SW1: 'P14 TOSS TOSS RAMP RAMP',
  },
  B21: {
    ...power,
    X1: 'P08 GND BIAS OUT VCC CTRL BIAS DISCHARGE VCC',
    U1: 'P07',
    R1: 'P11 CTRL BIAS',
    R2: 'P12 BIAS GND',
    R3: 'P02 DISCHARGE STORE',
    R4: 'P12 VCC DISCHARGE',
    R5: 'P03 LAMP OUT',
    LED1: 'P06 LAMP GND',
    C1: 'P05 STORE GND',
    C2: 'P04 VCC GND',
    C3: 'P04 CTRL GND',
    SW1: 'P14 BIAS BIAS STORE STORE',
  },
  B22: {
    ...power,
    D1: 'P58 VCC RAIL',
    R1: 'P03 RAIL L1',
    LED1: 'P06 L1 WIN1',
    R2: 'P01 RAIL WIN1',
    R3: 'P03 RAIL L2',
    LED2: 'P13 L2 WIN2',
    R4: 'P01 RAIL WIN2',
    Q1: 'P59 GND BASE1 WIN1',
    Q2: 'P59 GND BASE2 WIN2',
    R5: 'P11 WIN2 PUSH1',
    SW1: 'P14 BASE1 BASE1 PUSH1 PUSH1',
    R6: 'P11 WIN1 PUSH2',
    SW2: 'P14 PUSH2 PUSH2 BASE2 BASE2',
    R7: 'P02 BASE1 GND',
    R8: 'P02 BASE2 GND',
  },
  B23: {
    ...power,
    D1: 'P58 VCC RAIL',
    X1: 'P08 LAMP SENSE REF GND TIMER VT LAMP RAIL',
    U1: 'P63',
    R1: 'P02 RAIL TOP',
    R2: 'P02 TOP VT',
    R3: 'P02 VT SENSE',
    R4: 'P02 SENSE GND',
    PT1: 'P60 SENSE GND',
    R5: 'P11 LAMP REF',
    R6: 'P02 RAIL REF',
    R7: 'P02 RAIL LINK',
    R8: 'P02 LINK TIMER',
    R9: 'P10 TIMER EMPTY',
    SW1: 'P14 EMPTY EMPTY GND GND',
    R10: 'P01 RAIL LAMP',
    LED1: 'P06 LAMP GND',
    C1: 'P62 TIMER GND',
    C2: 'P04 RAIL GND',
  },
};
// Pinned lab settings that reuse the timer and socket in another circuit. Only the
// lab copy path selects them, so an edited copy is still compared with its own circuit.
const hold = {
  ...power,
  X1: 'P08 GND HOLD OUT VCC - HOLD - VCC',
  U1: 'P07',
  R1: 'P33 VCC HOLD',
  R2: 'P03 BTN GND',
  R3: 'P03 LAMP OUT',
  C1: 'P05 HOLD GND',
  C2: 'P04 VCC GND',
  LED1: 'P06 LAMP GND',
  SW1: 'P36 HOLD HOLD BTN BTN',
};
const tone = {
  ...power,
  X1: 'P08 GND TIMING OUT VCC - TIMING DISCHARGE VCC',
  U1: 'P07',
  R1: 'P01 VCC DISCHARGE',
  R2: 'P02 TIMING DISCHARGE',
  R3: 'P03 TONE OUT',
  C1: 'P49 TIMING GND',
  C2: 'P04 VCC GND',
  BZ1: 'P51 TONE GND',
};
const labProfiles = { 'capacitor-hold': hold, 'capacitor-hold-changed': { ...hold, C1: 'P04 HOLD GND' },
  'tone-generator': tone, 'tone-generator-changed': { ...tone, C1: 'P50 TIMING GND' } };
const holdRepair = 'Keep the capacitor hold circuit. Timer pins 2 and 6 join R1, C1 and the button. ' +
  'The button empties C1 through R2. The timer output drives the LED through R3. ' +
  'Repair the pin nets named above, then their paths.';
const toneRepair = 'Keep the tone generator circuit. Timer pins 2 and 6 join R2 and C1, and pin 7 joins R1 and R2. ' +
  'The timer output drives the piezo through R3. Repair the pin nets named above, then their paths.';
digital.forEach((signal, i) => {
  profiles.B08['R' + (i + 1)] = 'P10 ' + (i < 6 ? 'Z' + (i + 1) + ' ' + signal : signal + ' Z' + (i + 2));
});

const connections = {
  B07: [...display, 'LCD.VCC UNO.5V', 'BOARD UNO.D2', 'BOARD UNO.D3', 'BOARD UNO.GND'],
  B08: [
    ...display,
    'BOARD LCD.VCC',
    ...['5V', 'GND', ...digital, 'A0', 'A1', 'A2', 'A3'].map((s) => 'BOARD UNO.' + s),
  ],
};
const sensedPins = { D4: 'LS3', D7: 'LS6', D8: 'LS8', D11: 'LS11' };
const bufferedTester = {
  ...profiles.B08,
  BUF: 'P32',
  H_BUF_5V: 'P28 5V',
  H_BUF_GND: 'P28 GND',
};
for (const name of ['H_TOP', 'H_BOT', 'R3', 'R6', 'R7', 'R10'])
  bufferedTester[name] = bufferedTester[name].replace(/\bD\d+\b/g, (pin) => sensedPins[pin] || pin);
const bufferedJumpers = [
  ...connections.B08.filter((pair) => !Object.hasOwn(sensedPins, pair.split('UNO.')[1])),
  ...Object.entries(sensedPins).flatMap(([uno, ttl]) => ['BOARD BUF.' + ttl, 'BUF.' + uno + ' UNO.' + uno]),
  'BOARD BUF.5V', 'BOARD BUF.GND',
];
const adapter = {
  INPUT: 'P29 LS3 LS6 LS8 LS11 5V GND -',
  OUTPUT: 'P29 D4 D7 D8 D11 - - -',
  U2: 'P31 GND LS3 Sense4 GND LS6 Sense7 GND Sense8 LS8 GND Sense11 LS11 GND 5V',
  C2: 'P04 5V GND',
  RP1: 'P02 LS3 GND',
  RP2: 'P02 LS6 GND',
  RP3: 'P02 LS8 GND',
  RP4: 'P02 LS11 GND',
  RO1: 'P01 Sense4 D4',
  RO2: 'P01 Sense7 D7',
  RO3: 'P01 Sense8 D8',
  RO4: 'P01 Sense11 D11',
};
function endpoint(e) {
  return e.hole ? 'BOARD' : e.extra + '.' + e.pin;
}

// Compare sets of connected terminals. Reversing both the hole and net order
// of an unpolarized part leaves the same two terminal groups.
function addTerminal(groups, signal, terminal) {
  if (!groups.has(signal)) groups.set(signal, []);
  groups.get(signal).push(terminal);
}

function signatures(groups) {
  return new Map(
    [...groups].map(([net, pins]) => {
      const fixed = /^(GND|VCC|5V|[AD]\d+|LS(?:3|6|8|11))$/.test(net);
      const signature = (fixed ? net + ':' : '') + pins.sort().join(' ');
      return [signature, net];
    }),
  );
}

function checkReference(input, report, lab) {
  // A project revision changes on every edit. Only the source revision selects
  // a profile. Local examples keep their reference ID until copied. A pinned lab
  // copy passes its own id, which overrides whatever source the copy declares.
  const id = lab ?? input.source?.id ?? (input.id === 'B08-buffered' ? 'B08' : input.id);
  const adapterBoard = !lab && !input.source && id === 'b08-ttl-adapter';
  if (lab ? !Object.hasOwn(labProfiles, lab) : !adapterBoard && !Object.hasOwn(profiles, id)) return;
  const buffered = id === 'B08' && (input.source ? input.source.revision === 2 : input.id === 'B08-buffered');
  const roles = lab ? labProfiles[lab] : adapterBoard ? adapter : buffered ? bufferedTester : profiles[id];
  const parts = new Map([...input.parts, ...(input.extras || [])].map((p) => [p.id, p]));
  const mismatches = [];
  // B04@2 corrects the pre-power check and keeps the circuit of revision 1.
  const revisions = id === 'B04' ? [1, 2] : [buffered ? 2 : 1];
  if (!lab && input.source && !revisions.includes(input.source.revision)) mismatches.push('Unknown source revision for ' + id);
  const board = ['B06', 'B07', 'B08'].includes(id) ? 'T02' : 'T01';
  if (input.board.id !== board) mismatches.push('Use ' + board);
  for (const name of parts.keys()) if (!Object.hasOwn(roles, name)) mismatches.push('Unexpected role ' + name);
  const expectedGroups = new Map(),
    actualGroups = new Map();
  for (const [name, row] of Object.entries(roles)) {
    const [variants, ...pins] = row.split(' ');
    const part = parts.get(name);
    if (!part || !variants.split('|').includes(part.part)) {
      mismatches.push(name + ' requires ' + variants);
      continue;
    }
    const nets = part.nets || [];
    if (nets.length !== pins.length) mismatches.push(name + ' needs ' + pins.length + ' pins');
    const reversible = ['P01', 'P02', 'P03', 'P04', 'P10', 'P11', 'P12', 'P33', 'P49', 'P50', 'P51', 'P61'].includes(part.part);
    pins.forEach((signal, i) => {
      const net = nets[i];
      const pin = name + '.' + (i + 1);
      if (signal === '-' || !net) {
        if (signal !== '-' || net !== null)
          mismatches.push(pin + ' expected ' + (signal === '-' ? 'unused' : signal));
        return;
      }
      const terminal = reversible ? name : pin;
      addTerminal(expectedGroups, signal, terminal);
      addTerminal(actualGroups, net, terminal);
    });
  }
  const actual = signatures(actualGroups);
  for (const [group, signal] of signatures(expectedGroups)) {
    if (!actual.has(group))
      mismatches.push('Check ' + signal + ' connections for ' + expectedGroups.get(signal).join(', '));
  }
  if ((lab || ['B04', 'B09', 'B12', 'B13', 'B16', 'B17', 'B19', 'B20', 'B21', 'B23'].includes(id)) && parts.get('U1')?.into !== 'X1') mismatches.push('Seat U1 in X1');
  if (id === 'B08' && parts.get('IC')?.into !== 'ZIF') mismatches.push('Seat IC in ZIF');
  if (id === 'B06' && parts.get('MCU')?.hosts?.join(',') !== 'HA,HB')
    mismatches.push('Seat MCU on HA and HB in order');
  const jumpers = (input.jumpers || []).map((j) => [endpoint(j.from), endpoint(j.to)].sort().join(' '));
  const expected = (buffered ? bufferedJumpers : connections[id]) || [];
  const missing = expected.filter((pair) => !jumpers.includes(pair));
  const unexpected = jumpers.filter((pair) => !expected.includes(pair));
  const jumperOnly = !mismatches.length;
  if (missing.length) mismatches.push('Missing jumper pairs ' + missing.join(', '));
  if (unexpected.length) mismatches.push('Unexpected jumper pairs ' + unexpected.join(', '));
  report.intent = { profile: id, status: mismatches.length ? 'mismatch' : 'matched', mismatches };
  report.checks.push(id + ' inventory, pin groups and jumper pairs');
  if (mismatches.length) {
    report.errors.push({
      code: 'INTENT_MISMATCH',
      path: jumperOnly ? '/jumpers' : '/parts',
      message: id + ' mismatch. ' + mismatches.join('. '),
      fix: lab ? (lab.startsWith('tone-generator') ? toneRepair : holdRepair) : 'Compare the source roles, pin groups and module connections. Update the routes with the pins.',
    });
  }
}
module.exports = { checkReference, profileIds: Object.freeze(Object.keys(profiles)) };
