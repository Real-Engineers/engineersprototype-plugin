
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { hostedSnapshot } from '../library/hosted.mjs';
import { keepCorrections } from '../library/verified-dimensions.mjs';

const target = new URL('../library/physical-components.json', import.meta.url);
const load = file => JSON.parse(readFileSync(file, 'utf8'));
const [digikey, kicad, output = target] = process.argv.slice(2);
assert(digikey && kicad, 'Pass the extracted DigiKey and KiCad component JSON files.');
const before = load(target);
const { readSnapshot } = createRequire(import.meta.url)('./library.js');
const previous = hostedSnapshot(readSnapshot());
const normalize = value => value.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
const brands = [
  [/TEXASINSTRUMENTS|^TI$/, 'TI'],
  [/ONSEMI|FAIRCHILD/, 'ONSEMI'],
  [/NXP|FREESCALE/, 'NXP'],
  [/STMICRO/, 'ST'],
  [/ANALOGDEVICES|LINEARTECHNOLOGY|MAXIMINTEGRATED/, 'ADI'],
  [/MICROCHIP|ATMEL/, 'MICROCHIP'],
  [/INFINEON|INTERNATIONALRECTIFIER|CYPRESSSEMICONDUCTOR/, 'INFINEON'],
  [/TECONNECTIVITY|TYCOELECTRONICS/, 'TE'],
  [/DIODESINC/, 'DIODES'],
];
function brand(name) {
  const key = normalize(name);
  return brands.find(([pattern]) => pattern.test(key))?.[1]
    ?? key.replace(/(?:INCORPORATED|INC|LTD|LLC|CORPORATION|CORP|GMBH)$/, '');
}
const code = record => brand(record.manufacturer) + '/' + normalize(record.mpn);
const design = record => {
  const company = brand(record.manufacturer);
  const prefix = record.manufacturer.toUpperCase() + '/';
  const device = record.designKey.toUpperCase().startsWith(prefix)
    ? record.designKey.slice(prefix.length)
    : record.designKey.slice(record.designKey.indexOf('/') + 1);
  const partNumber = normalize(device);
  // ST uses TR for tape-and-reel and RG for tube packing on these device codes.
  return company + '/' + (company === 'ST' ? partNumber.replace(/(?:TR|RG)$/, '') : partNumber);
};
const existing = new Set(Object.values(previous.parts)
  .filter(record => record.type !== 'component' && record.manufacturer && record.mpn)
  .map(code));
const seen = new Set();
const designs = new Set();
const retained = new Map(before.entries.map(entry => [code(entry), entry.id]));
const published = new Map(before.entries.map(entry => [entry.id, entry]));
const picked = [];
// Candidates the shared manual engine cannot yet draw as themselves. A held record takes no ID.
// To admit one, give its package a builder and remove it here; it is appended after the last ID.
const held = new Set([
  // Nexperia DSN1608-2: a one-way diode would be a plain chip block with no cathode mark.
  ...['PTVS10VZ1USK', 'PTVS12VZ1USK', 'PTVS15VZ1USK', 'PTVS18VZ1USK', 'PTVS20VZ1USK', 'PTVS22VZ1USK', 'PTVS26VZ1USK', 'PTVS5V0Z1USK', 'PTVS7V5Z1USK']
    .map(mpn => 'NEXPERIA/' + mpn),
  // TO-262-3_Vertical: no upright package builder.
  'INFINEON/BUZ31H3046',
]);
let next = 6001 + before.entries.length;
for (const row of [...load(digikey), ...load(kicad)]) {
  assert(row.manufacturer && row.mpn && row.designKey && row.package, 'Incomplete component identity');
  const orderCode = code(row);
  const designCode = design(row);
  // A published part stays even when a lab later adds the same device under its own ID.
  if (!retained.has(orderCode) && (existing.has(orderCode) || existing.has(designCode))) continue;
  if (seen.has(orderCode) || designs.has(designCode) || seen.has(designCode) || designs.has(orderCode) || held.has(orderCode)) continue;
  assert(row.sourceRecord?.startsWith('https://') && row.drawingSource?.startsWith('https://'), row.mpn + ' source provenance');
  assert(row.bodyMM?.length > 0 && row.bodyMM.width > 0 && row.footprint?.outline.length >= 3 && row.pins?.length,
    row.mpn + ' package geometry');
  seen.add(orderCode);
  designs.add(designCode);
  const id = retained.get(orderCode) ?? 'P' + next++;
  picked.push(keepCorrections({ ...row, id, designKey: designCode }, published.get(id)));
  if (picked.length === 1135) break;
}
assert.equal(picked.length, 1135, 'Insufficient distinct, documented parts');
picked.sort((a, b) => a.id.localeCompare(b.id));
assert(before.entries.every((entry, i) => picked[i].id === entry.id && code(picked[i]) === code(entry)),
  'A published identity would change');
writeFileSync(output, '{\n  "sourcedOn": ' + JSON.stringify(before.sourcedOn) + ',\n  "entries": [\n' +
  picked.map(entry => '    ' + JSON.stringify(entry)).join(',\n') + '\n  ]\n}\n');
console.log('Selected', picked.length, 'distinct physical components from', new Set(picked.map(e => e.manufacturer)).size, 'manufacturers');
