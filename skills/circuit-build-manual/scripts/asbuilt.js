'use strict';

// Observations describe shapes and positions, never a part order code or a netlist.
const CM = require('../assets/helpers');
const names = {
  res: 'resistor',
  cap: 'capacitor',
  led: 'LED',
  to92: 'three-lead package',
  buzzer: 'sounder',
  tact: 'push button',
  zif: 'ZIF socket',
  dip: 'DIP socket',
  header: 'header',
};

// Check direct claims one at a time. Negating an earlier claim must not
// suppress a later one. Free-form prose still needs human review.
function claimsVerification(text) {
  const plain = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s:–—_-]+/g, ' ');
  const claims =
    /\b(?:(?:layout|connectivity|circuit|electrical(?:ly)?|physically|wiring)(?: checks?)?(?: is| was| has| have| been| fully| now)* (?:verified|approved|checked|tested|reviewed|passed)|(?:safe|ready) to power)\b/g;
  for (const m of plain.matchAll(claims)) {
    if (!/\b(?:not|never|isn't|wasn't|hasn't)(?: been| yet| considered| fully)* $/.test(plain.slice(0, m.index)))
      return true;
  }
  return false;
}

function describePosition(p) {
  const details = [p.holes.join(', ')];
  if (p.n) details.push(p.n + ' pins ' + p.dir);
  if (p.type === 'tact') details.push('switch ' + (p.dir || 'right'));
  if (p.type === 'led') details.push(p.color + (p.size ? ' · ' + p.size + ' mm' : ' · size unknown'));
  return details.join(' · ');
}

// Validate the whole list before constructing geometry. Repeated extra fields
// otherwise cost one edit per part. Limit the number of returned diagnostics.
function observationErrors(parts) {
  const errors = [];
  for (const [i, p] of parts.entries()) {
    if (errors.length >= 32) break;
    const path = '/parts/' + i;
    const requireField = (ok, code, field, message) => {
      if (!ok && errors.length < 32) errors.push({ code, path: field, items: [p.id], message });
    };
    const row = ['zif', 'dip', 'header'].includes(p.type);
    const count = row || p.type === 'tact' ? 1 : p.type === 'to92' ? 3 : 2;
    requireField(
      p.holes.length === count,
      'PIN_COUNT',
      path + '/holes',
      'Supply ' + count + ' estimated hole(s).',
    );
    if (row) {
      requireField(
        p.n && (p.type === 'header' || (p.n >= 4 && p.n % 2 === 0)),
        'OBSERVATION',
        path + '/n',
        p.type === 'header'
          ? 'Set n to the estimated number of header pins.'
          : 'Set n to an even total of at least four socket pins.',
      );
      requireField(p.dir, 'OBSERVATION', path + '/dir', 'Set dir to the direction from pin 1 toward pin 2.');
    } else {
      requireField(!p.n, 'OBSERVATION', path + '/n', 'Remove n from this ' + names[p.type] + '.');
      if (p.type === 'tact') {
        requireField(
          !p.dir || ['right', 'down'].includes(p.dir),
          'OBSERVATION',
          path + '/dir',
          'Set the switch direction to right or down, or omit dir for right.',
        );
      } else {
        requireField(
          !p.dir,
          'OBSERVATION',
          path + '/dir',
          'Remove dir from this ' + names[p.type] + '. The holes determine its orientation.',
        );
      }
    }
    requireField(
      p.type === 'led' ? p.color : !p.color && !p.size,
      'OBSERVATION',
      path,
      'Specify lens color for LEDs only. The optional lens size is in mm.',
    );
  }
  return errors;
}

function resolvePhoto(input, board, parseHole, requireField) {
  const { parts, steps, under = [], alignment, questions, evidence } = input;
  const phases = new Map(steps.map((s) => [s.id, s.phase]));
  const ids = new Set(parts.map((p) => p.id));
  requireField(
    steps[0].phase === 'cover' && steps.slice(1).every((s) => s.phase !== 'cover'),
    'VIEW_ORDER',
    '/steps',
    'Begin with one cover, then describe the board in views.',
  );
  if (under.length) {
    requireField(
      alignment && new Set(alignment.landmarks.map((x) => x.trim().toLowerCase().replace(/\s+/g, ' '))).size >= 2,
      'ALIGNMENT',
      '/alignment',
      'Align the mirrored underside using two distinct landmarks visible on both faces.',
    );
  }
  const checkText = (text, path) => {
    requireField(
      !claimsVerification(text),
      'ESTIMATE_CLAIM',
      path,
      'Keep photo observations separate from verification or test claims.',
    );
  };
  checkText(input.title, '/title');
  questions.forEach((q, i) => checkText(q, '/questions/' + i));
  alignment?.landmarks.forEach((m, i) => checkText(m, '/alignment/landmarks/' + i));
  const resolved = parts.map((p, i) => {
    const path = '/parts/' + i;
    checkText(p.note, path + '/note');
    checkText(p.value || '', path + '/value');
    requireField(phases.get(p.step) === 'top', 'PHOTO_VIEW', path + '/step', 'Assign the part to a top view.');
    const pins = p.holes.map(parseHole);
    const [a, b] = pins;
    const description = names[p.type] + (p.value ? ' · ' + p.value : '');
    const o = {
      id: p.id,
      step: p.step,
      value: p.value ?? '?',
      approx: true,
      name: description,
      title: p.id + ' · ' + description,
      info: p.confidence + ' · ' + p.note,
      n: p.n,
      dir: p.dir,
    };
    switch (p.type) {
      case 'zif':
      case 'dip':
        return CM.P[p.type]({ ...o, pin1: a });
      case 'header':
        return CM.P.header({ ...o, from: a });
      case 'res':
      case 'cap':
        return CM.P[p.type]({ ...o, from: a, to: b, body: 'blue' });
      case 'led':
        return CM.P.led({ ...o, anode: a, cathode: b, color: p.color, size: p.size });
      case 'buzzer':
        return CM.P.buzzer({ ...o, plus: a, minus: b });
      case 'to92':
        return CM.P.to92({ ...o, pins });
      case 'tact':
        return CM.P.tact({ ...o, at: a, vertical: p.dir === 'down' });
    }
  });
  const traces = under.map((w, i) => {
    const path = '/under/' + i;
    checkText(w.note, path + '/note');
    requireField(!ids.has(w.id), 'DUPLICATE_ID', path + '/id', 'Use a unique part or trace ID.');
    ids.add(w.id);
    requireField(
      phases.get(w.step) === 'under',
      'PHOTO_VIEW',
      path + '/step',
      'Assign the trace to an underside view.',
    );
    requireField(
      w.pts.every(
        ([x, y], j) =>
          x <= board.cols + 1 && y <= board.rows + 1 && (!j || x !== w.pts[j - 1][0] || y !== w.pts[j - 1][1]),
      ),
      'TRACE_PATH',
      path + '/pts',
      'Use distinct consecutive points within two intervals of the board, in top-view grid coordinates.',
    );
    return { ...w, note: w.confidence + ' · ' + w.note };
  });
  const views = steps.map((s, i) => {
    checkText(s.title, '/steps/' + i + '/title');
    checkText(s.say, '/steps/' + i + '/say');
    const tables = [];
    const items = parts.filter((p) => p.step === s.id);
    if (items.length)
      tables.push({
        title: 'Estimated positions',
        head: ['Part', 'Holes or anchor', 'Reading'],
        open: true,
        rows: items.map((p) => [
          p.id + ' · ' + names[p.type],
          describePosition(p),
          p.confidence + ' · ' + (p.value ?? 'value unknown') + '. ' + p.note,
        ]),
      });
    const paths = traces.filter((w) => w.step === s.id);
    if (paths.length)
      tables.push({
        title: 'Estimated paths · top view from [0, 0]',
        head: ['Trace', 'Observation and path [column, row]'],
        open: true,
        rows: paths.map((w) => [
          w.id + (w.bare ? ' · bare' : ' · insulated'),
          w.note + ' ' + w.pts.map((q) => '[' + q.join(', ') + ']').join(' → '),
        ]),
      });
    return {
      ...s,
      flip: s.phase === 'under',
      tone: s.phase === 'under' ? 'solder' : '',
      say: '<p>' + s.say + '</p>',
      tables,
    };
  });
  const cover = views[0];
  cover.say =
    '<p>Positions may be off by one or two holes. ' +
    'Do not use this model as wiring or power-up instructions.</p>' +
    (evidence === 'reported'
      ? '<p>Based on reported observations. The author did not inspect the images.</p>'
      : '') +
    cover.say;
  cover.tables.push({
    title: 'Open questions',
    head: ['What to confirm'],
    open: true,
    rows: questions.map((q) => [q]),
  });
  if (alignment)
    cover.tables.push({
      title: 'Underside alignment',
      head: ['Rotate ' + alignment.rotate + '° clockwise, then mirror left to right'],
      rows: alignment.landmarks.map((l) => [l]),
      open: false,
    });
  return {
    schemaVersion: 1,
    revision: input.revision,
    mode: 'asbuilt',
    evidence,
    meta: { id: input.id, title: input.title, brand: 'Estimated from photos', sub: 'Electrical checks skipped' },
    board: { ...board, id: input.board.id },
    parts: resolved,
    under: traces,
    steps: views,
    phases: { top: 'Component side', under: 'Solder side', review: 'Review' },
  };
}

function photoReport(input, project, result) {
  result.map = 'Estimated positions · pin connections unknown\n' + result.map.replace(/\(nc_[\w-]+\)/g, '');
  result.checks = [
    'schema',
    'board record',
    'view references',
    'occupancy',
    'estimated body clearance',
    'trace bounds',
  ];
  result.skipped = ['connectivity', 'electrical verification', 'circuit function', 'part ratings', 'physical fit'];
  result.estimate = {
    evidence: input.evidence,
    alignment: input.alignment,
    questions: input.questions,
    unknownValues: input.parts.filter((p) => p.value === null).map((p) => p.id),
    traces: input.under?.length || 0,
  };
  if (result.warnings.length) {
    const cover = project.steps[0];
    cover.say +=
      '<p><b>' + result.warnings.length + ' geometry warnings.</b> Review the estimated positions below.</p>';
    cover.tables.push({
      title: 'Geometry warnings',
      head: ['Possible placement conflicts'],
      open: true,
      rows: result.warnings.map((w) => [w.message]),
    });
  }
}
module.exports = { resolvePhoto, photoReport, observationErrors };
