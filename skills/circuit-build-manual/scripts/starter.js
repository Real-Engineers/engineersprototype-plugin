'use strict';

// These inputs are bundled with the skill. Never load a path from project data.
const first = require('../library/batch-1.json');
const batches = [
  require('../library/batch-2.json'),
  require('../library/batch-3.json'),
  require('../library/batch-4.json'),
];
const records = {
  ...first,
  snapshot: 'starter-2026-12-20',
  boards: { ...first.boards },
  parts: { ...first.parts },
};
for (const batch of batches) {
  for (const kind of ['boards', 'parts']) {
    for (const [id, record] of Object.entries(batch[kind])) {
      if (Object.hasOwn(records[kind], id)) throw Error('Duplicate starter record ' + id);
      records[kind][id] = record;
    }
  }
}
// Sensors, diodes, an NPN transistor, a comparator and a 100 µF capacitor, first pinned in starter-2026-12-29.
Object.assign(records.parts, require('../library/b08-buffer.json'), require('../library/labs.json'), require('../library/batch-5.json'));
module.exports = records;
