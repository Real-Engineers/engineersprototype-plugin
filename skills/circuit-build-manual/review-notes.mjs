// Findings from docs/phase-1/independent-*.md. Keep the historical fixtures unchanged.
const switchNote =
  'P14 and P36 describe the same B3F-1000 switch with different pin labels. Follow the labels for this revision.';
export const partNotes = {
  P14: switchNote,
  P22: 'The LCD sources disagree on dimensions. Measure the actual display and backpack before fixing the spacing.',
  P26: 'The ZIF socket lacks a confirmed vendor drawing. Check the lever, pin order and footprint before assembly.',
  P35: 'Draft P35 revision 1 uses the discontinued BC547B order code. Check the package and lead order of any alternative before changing the design. No substitute has been approved.',
  P36: switchNote,
  P57: 'Vishay publishes only a 1 V maximum at 10 mA for the 1N4148. The typical drops in this record are read from a graph.',
  P60: 'The TEPT5600 data sheet gives 630 µA at 100 lux in its table but about 350 µA in its graphs. This record uses the graphs. All of them are for filament-bulb light (CIE illuminant A). White LED light gives about a third of the current at the same lux, estimated from the spectral curve. Photocurrent varies about nine to one between parts, and the sensor sees only about 20 degrees either side of its axis.',
};
export const labNotes = {
  'duty-cycle':
    'Capacitor tolerance can move both times by about a quarter. Compare the lit time with the dark time: that ratio depends mainly on R1 and R2. Leakage in C1 can raise it a little with 100 kΩ.',
  'series-leds':
    'The LED voltage drop is specified at 10 mA. With two LEDs the current is much lower, so R1 typically reads nearer 1.4 V than 1.20 V. Part and supply spread can put it between about 0.6 and 1.8 V.',
  'led-colour':
    'The red and green LED voltage drops were specified at different test currents. These are fixed-drop estimates. Measure the resistor voltage to compare actual currents.',
  'series-resistors':
    'The LED voltage drop is specified at 10 mA. Both settings run below that, so the currents are estimates and may differ. The voltages across R1 and R2 should still follow their resistances.',
  'parallel-resistors':
    'The LED voltage drop is specified at 10 mA. Both settings run below that, so the currents are fixed-drop estimates. The voltage across R1 and R2 stays about the same in both settings.',
  'led-dimmer':
    'The red LED forward drop is specified at 10 mA. Both settings pass far less current, so these are fixed-drop estimates. Measure the R1 voltage to check them.',
  'diode-drop':
    'The forward voltages are read from typical curves. The 1N4148 is guaranteed only below 1 V at 10 mA. The BAT85S is guaranteed below 0.40 V at 10 mA. Warm parts read lower.',
  'transistor-gain':
    'The estimate uses a gain of 200. For gains from 70 to 300 the reading across R3 is 0.5 to 2.1 V with 100 kΩ and 1.0 to 4.2 V with 1 kΩ. Gain is specified at 1 V across the transistor, so expect small differences.',
  'capacitor-hold':
    'Timer threshold and capacitor tolerances can move the 10 µF hold time from about 0.5 to 2.3 seconds. The LED also lights once at power-on.',
};
// Statements from each build's perfboard guide that the breadboard page must also carry.
const unprotected = 'This build has no reverse-polarity protection.';
const limited = ' Use a current-limited supply set to about 50 mA.';
const either = ' If your supply has a current limit, set it near 50 mA.';
export const breadboardCautions = {
  // The workbench keys these labs by project. Their public pages have their own caution.
  'diode-drop': unprotected,
  'diode-drop-changed': unprotected,
  'transistor-gain': unprotected,
  'transistor-gain-changed': unprotected,
  B09: unprotected + limited,
  B10: 'Measure an unknown supply first. Never connect mains or AC.',
  B11: unprotected + ' Touch a grounded object before handling the 2N7000.',
  B12: unprotected + limited,
  B13: unprotected + limited,
  B14: unprotected + either,
  B15: unprotected + either,
  B17:
    'D1 is there to block a reversed supply. It does not protect a chip fitted backwards, so check the notch twice. Use a supply that is isolated from mains, because you touch the thermistor. The chip is an LM393P, not a 555.' + either +
    ' Use it in a room between about 20 and 30 °C.' +
    ' With power on, turn RV1 until the lamps just change over to green. In a room below about 28 °C, turn it a further quarter turn counterclockwise. In a warmer room, leave that out. Pinch only the dry bead of the thermistor and red should take over. Skin across its bare leads looks like warming. In a room near 30 °C your fingers are hardly warmer than the bead. In a hotter room it may not change over at all. This is a demonstration, not a safety alarm or a thermometer.',
  B18:
    'Use only 5 V. The buzzer’s limit is 7 V. D1, marked BAT85S, is there to block a reversed supply. D2, marked V4148, and the 220 Ω R4 absorb the kick from the buzzer when it switches off, so leave neither out. Nothing protects the buzzer if it is fitted backwards, so check its + mark twice. The 2N3904 and the 2N7000 have the same shape, so read each marking. The 2N3904’s leads run emitter, base, collector. A BC547 has the opposite order and would sit backwards. Touch a grounded metal object before handling the 2N7000. White LED light counts for much less than filament light, so aim the dome at the opening. Use the 12 mm 5 V active buzzer, not a bare coil or a passive sounder. Keep it away from your ear. If your supply has a current limit, set it near 100 mA. This is a toy, not a security alarm.',
  B19:
    unprotected + ' A reversed supply can destroy the chip and C1. A chip fitted backwards can also be damaged. C1 is polarised. Its striped lead goes to supply negative. The black band of D1 goes to the timer pins 2 and 6 side. If the lamp looks lit all the time, or only flickers about every 4 seconds, disconnect and check D1. It may be backwards.' + either,
  B20:
    'Use only a regulated 5 V DC supply. D1 is there to block a reversed supply. It does not protect a chip fitted backwards, so check the notch twice. The chip is an LM393P, not a 555. The 4.7 kΩ and 47 kΩ resistors differ only in the third band.' + either +
    ' Hold SW1 for about a second and both lamps glow. Let go and one stays lit. Green is heads and red is tails. By calculation the average is 39 to 53 heads in 100, depending on the parts. Chance adds about ten either way, so use it for games, not for anything that matters.',
  B21:
    unprotected + ' Use only a regulated 5 V DC supply. A reversed supply can destroy the chip and harm C1. A chip fitted backwards can also be damaged. C1 is polarised. Its striped lead goes to supply negative. The 4.7 kΩ and 47 kΩ resistors differ only in the third band.' + either +
    ' The lamp may start lit or dark. Leave about two seconds between presses so C1 can catch up. If the lamp changes only once, disconnect and check the stripe on C1.',
  B22:
    'Use only a regulated 5 V DC supply. D1 is there to block a reversed supply. The 2N3904’s leads run emitter, base, collector. A BC547 has the opposite order and would sit backwards, so read the marking. The 4.7 kΩ and 47 kΩ resistors differ only in the third band.' + either +
    ' Both lamps stay dark until someone presses. The first to press and hold lights their own lamp and locks the other out. Presses within about five milliseconds of each other are too close to call, because button contacts bounce. Nobody lets go until the lamps have been read. If the winner lets go first, the other lamp lights instead.',
  B23:
    'Use only a regulated 5 V DC supply. D1 is there to block a reversed supply. It does not protect a chip fitted backwards, so check the notch twice. The chip is an LM393P, not a 555. PT1 looks like a clear LED but goes the other way round. LED1 backwards would sit right at its 5 V reverse limit, so check its flat edge. C1 is polarised. Its striped lead goes to supply negative. The 4.7 kΩ and 47 kΩ resistors differ only in the third band.' + either +
    ' In a lit room the lamp comes on after a few seconds. Put the board in a box that is dark inside, with the dome of PT1 facing the opening. Press SW1 for about half a second, let go and shut the lid within two seconds, without trapping the supply leads. Leave it shut for at least fifteen seconds, because an earlier opening may be forgotten. If light reaches the sensor after that, the lamp comes on and stays on until you press SW1. By estimate it needs 2 to 80 lux of white LED light, and the sensor sees only about 20 degrees either side of its axis. It needs power the whole time. After any power cut, even a short one, do not trust the lamp. Press SW1 and set it again. Use it indoors at normal room temperature. If the lamp goes out by itself when you shut the lid after those fifteen seconds, disconnect and check the stripe on C1. A leaky C1 does the same. If it lights while the box stays dark and the power stays on, disconnect and check R5 and R6, then try another LM393P. This is a toy, not a security alarm.',
  B16:
    unprotected +
    ' Use a current-limited supply set to about 150 mA. Touch a grounded metal object before handling the 2N7000. R4 goes across the buzzer and carries the buzzer coil’s current when the transistor switches off. Do not leave it out. Use the 12 mm 5 V active buzzer with its own drive circuit, not a bare coil or a passive sounder. Keep the buzzer away from your ear, as it is loud.',
};
const noted = ['led-colour', 'series-resistors', 'parallel-resistors', 'led-dimmer', 'capacitor-hold', 'duty-cycle', 'series-leds',
  'diode-drop', 'transistor-gain'];
// Revision 1 of these labs has no resistor from the transistor base to ground.
export const floatingBase = (id, revision) => revision === 1 && ['switch', 'relay-driver'].includes(id?.replace(/-changed$/, ''));
export function reviewNote(id, revision) {
  const lab = id?.replace(/-changed$/, '');
  const part = lab === 'switch' ? partNotes.P35 : undefined;
  if (floatingBase(id, revision))
    return 'Assembly on hold. Releasing the button leaves the transistor base floating, so the LED or relay may stay on. Copy the lab again to get revision 2, which adds the missing resistor.' + (part ? ' ' + part : '');
  if (part) return part;
  if (revision === 1 && noted.includes(lab)) return labNotes[lab];
  if (id === 'B08' && revision === 2)
    return 'Assembly on hold. The socket housings at R-10 and R-11 may overlap by 0.51 mm. Verify clearance and the separate HCT125 adapter before applying power.';
  if (revision === 1 && Object.hasOwn(partNotes, id)) return partNotes[id];
}
// Long lists carry holds only. The full note comes with the record itself.
export function holdNote(id, revision) {
  const note = reviewNote(id, revision);
  return note?.startsWith('Assembly on hold') ? note : undefined;
}

// Only fixed, trusted review text goes into the standalone viewer.
export function annotateManual(html, source) {
  const note = reviewNote(source?.id, source?.revision ?? 1);
  if (!note) return html;
  return html.replace(
    '<div id="panel">',
    '<div id="panel"><aside role="note" style="flex:none;max-height:10vh;overflow:auto;padding:6px 12px;background:#fff0ce;color:#572e02;font:600 13px/1.35 system-ui">' +
      note +
      '</aside>',
  );
}
