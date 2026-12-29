'use strict';

// Data-only entry point. Do not import the local JavaScript loader here.
const CM = require('../assets/helpers.js');
const { checkLayout } = require('./check_layout.js');
const { checkReference } = require('./reference');
const { resolvePhoto, photoReport, observationErrors } = require('./asbuilt');
const records = require('./starter');
const legacy = require('./records.json');
const MAX_BYTES = 512 * 1024;
const validators = new Map();

function parseHole(name) {
  const m = /^([A-Z]{1,2})-([1-9]\d{0,2})$/.exec(name);
  if (!m) throw new Error('Expected a hole like F-5');
  const row = [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  return [Number(m[2]) - 1, row - 1];
}

function report(result, checks, skipped, estimated = false) {
  const ok = !result.errors.length;
  return {
    ...result,
    status: !ok ? 'needs_correction' : estimated ? 'estimated' : 'layout_checked',
    canPreview: ok,
    checks,
    skipped,
  };
}

const layoutChecks = ['steps', 'occupancy', 'footprints', 'routes'];
function checkResolved(project) {
  const estimated = project.mode === 'asbuilt';
  const result = checkLayout(project);
  const checks = [...layoutChecks, 'jumper endpoints'];
  const skipped = ['circuit function', 'part ratings', 'physical fit'];
  if (project.parts.some(p => p.type === 'nano')) checks.push('module alignment');
  if (project.extras?.length && project.extras.every(e => e.bodyMM)) checks.push('off-board module clearance');
  if (project.mappedJumpers) checks.push('jumper signal mapping');
  else skipped.push('jumper signal mapping');
  if (estimated) skipped.push('connectivity');
  else checks.push('connectivity');
  return report(result, checks, skipped, estimated);
}

function failed(errors, checks = []) {
  return { report: report({ errors, warnings: [] }, checks, [...layoutChecks, 'connectivity']) };
}

function checkJSON(source, catalog) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > MAX_BYTES)
    return failed([{ code: 'INPUT_SIZE', path: '', message: 'Supply a JSON document up to 512 KiB.' }]);
  let input;
  try {
    input = JSON.parse(source);
  } catch {
    return failed([{ code: 'INVALID_JSON', path: '', message: 'Expected JSON data.' }]);
  }
  return checkProject(input, catalog);
}

// The service can add its own instruction and intent findings after a valid
// layout. Never return a renderable project if any of the checks failed.
function checkProject(input, catalog = records, checkDelivery) {
  const photo = input?.mode === 'asbuilt';
  if (!validators.has(photo)) {
    const Ajv = require('ajv/dist/2020');
    const schema = photo ? require('../schema/asbuilt-v1.schema.json') : require('../schema/project-v1.schema.json');
    validators.set(photo, new Ajv({ ownProperties: true }).compile(schema));
  }
  const validate = validators.get(photo);
  if (!validate(input)) {
    const { instancePath, keyword, params, message } = validate.errors[0];
    const field = params.additionalProperty || params.missingProperty;
    return failed(
      [
        {
          code: instancePath === '/schemaVersion' ? 'UNSUPPORTED_VERSION' : 'SCHEMA',
          path: instancePath + (field ? '/' + field : ''),
          keyword,
          message: photo && keyword === 'enum' ? 'Choose one of ' + params.allowedValues.join(', ') + '.' : message,
        },
      ],
      ['schema'],
    );
  }
  try {
    if (photo) {
      const board = lookup(catalog, 'boards', input.board.id, input.board.revision, '/board');
      const errors = observationErrors(input.parts);
      if (errors.length) return failed(errors, ['schema', 'resolution']);
      const project = resolvePhoto(input, board, parseHole, requireField);
      const report = checkResolved(project);
      report.revision = input.revision;
      photoReport(input, project, report);
      return report.canPreview ? { project, report } : { report };
    }
    const project = resolve(input, catalog);
    const result = checkResolved(project);
    result.checks.unshift('schema', 'records', 'instructions');
    result.revision = input.revision;
    result.bom = billOfMaterials(project);
    if (!result.canPreview) return { report: result };
    checkReference(input, result);
    checkSounderInstructions(input, project, result);
    checkFoldSources(project, result);
    if (checkDelivery) checkDelivery(project, result);
    if (result.errors.length) {
      result.layoutStatus = result.status;
      result.status = 'needs_correction';
      result.canPreview = false;
      return { report: result };
    }
    addManualDetails(project, result, catalog);
    return { project, report: result };
  } catch (error) {
    if (!(error instanceof InvalidProject)) throw error;
    return failed([error.finding], ['schema', 'resolution']);
  }
}

class InvalidProject extends Error {
  constructor(code, path, message) {
    super(message);
    this.finding = { code, path, message };
  }
}
function requireField(condition, code, path, message) {
  if (!condition) throw new InvalidProject(code, path, message);
}

function lookup(catalog, kind, id, revision, path) {
  const history = catalog === records ? legacy : catalog.legacy;
  const record = [catalog[kind][id], history?.[kind]?.[id]].find((r) => r?.revision === revision);
  requireField(
    record,
    'UNKNOWN_RECORD',
    path,
    'No record for ' + id + ' at revision ' + revision + '. Choose an available revision.',
  );
  requireField(record.status !== 'withdrawn', 'WITHDRAWN_RECORD', path, id + ' withdrawn. ' + record.reason);
  return record;
}

function resolvePart(item, record, point, path) {
  const { id, step, nets, into, dir, info } = item;
  const type = record.type;
  const holes = (item.holes || []).map(point);
  const o = { ...record, id, step, nets, dir, info: info || record.orientation };
  requireField(!item.formed || (item.part === 'P04' && item.revision === 2), 'PLACEMENT', path,
    'Only the P04@2 ceramic supports the optional two-interval lead forming.');
  if (type === 'nano') {
    requireField(item.hosts && !nets && !into && !holes.length && !dir, 'MODULE_HOSTS', path,
      'Select the D12 and D13 header rows in hosts. The Nano inherits their pins.');
    return { id, type, step, hosts: item.hosts.slice(), info: o.info, pins: [] };
  }
  requireField(type === 'dipsw' ? item.state?.length === record.n / 2 : !item.state, 'SWITCH_STATE', path + '/state',
    type === 'dipsw' ? id + ' needs a state of on or off for each of its ' + record.n / 2 + ' switches.' : 'Only a DIP switch has a state.');
  requireField(!item.hosts, 'MODULE_HOSTS', path, 'Only a mounted module can specify hosts.');
  if (record.bodyMM) {
    const dip = ['chip', 'dip', 'relay', 'dipsw'].includes(type);
    const radial = ['cap', 'led', 'ecap', 'ntc', 'photo'].includes(type);
    const pitch = type === 'ecap' ? record.formedPitchMM : record.pitch;
    requireField(
      (!dip || (pitch === CM.PITCH && record.rowSpacingMM === 3 * CM.PITCH)) &&
        (type !== 'terminal' || (pitch > 0 && Number.isInteger(pitch / CM.PITCH))) &&
        (!radial || pitch === record.span * CM.PITCH),
      'INCOMPATIBLE_PITCH', path, id + ' needs a supported pin pitch and row spacing for this grid.',
    );
    if (type === 'ecap') {
      o.dia = record.bodyMM.width;
      o.height = record.bodyMM.height;
    }
    if (['led', 'photo'].includes(type)) o.size = record.bodyMM.width;
    if (type === 'terminal') {
      o.names = record.pins;
      o.spacing = record.pitch / CM.PITCH;
    }
  }
  if (type === 'chip') {
    requireField(
      into && !holes.length && !nets && !dir,
      'INVALID_SOCKET',
      path,
      id + ' needs a host socket and inherits its pin connections.',
    );
    return CM.P.chip({ ...o, into });
  }
  const anchor = ['dip', 'zif', 'terminal', 'header', 'tact', 'rgbled', 'relay', 'dipsw'].includes(type);
  const count = ['to92', 'trimpot'].includes(type) ? 3 : anchor ? 1 : 2;
  requireField(
    !into && holes.length === count && (anchor ? !!dir : !dir),
    'PLACEMENT',
    path,
    id + (anchor
      ? ' needs only the pin 1 hole in holes and a dir toward pin 2. The footprint supplies the other holes.'
      : ' needs exactly ' + count + ' holes in pin order and no dir.'),
  );
  requireField(
    nets && nets.length === (record.n || (['to92', 'trimpot'].includes(type) ? 3 : type === 'tact' && record.internal ? 4 : 2)),
    'PIN_COUNT',
    path + '/nets',
    id + ' needs one net per pin. Use null for unused pins.',
  );
  const [a, b] = holes;
  if (!anchor) {
    const dx = Math.abs(a[0] - b[0]),
      dy = Math.abs(a[1] - b[1]);
    requireField(
      (dx === 0 || dy === 0) && dx + dy > 0 &&
        (item.formed ? dx + dy === 2 : record.spans ? record.spans.includes(dx + dy) : !record.span || dx + dy === record.span),
      'PIN_SPACING',
      path + '/holes',
      id + ' needs two different holes in one row or column' +
        (record.span || record.spans ? ', ' + (item.formed ? 2 : record.span || record.spans.join(' or ')) + ' grid intervals apart.' : '.'),
    );
  }
  switch (type) {
    case 'res':
    case 'cap':
    case 'ldr':
    case 'ntc':
    case 'piezo':
      return CM.P[type]({ ...o, from: a, to: b });
    case 'led':
    case 'diode':
      return CM.P[type]({ ...o, anode: a, cathode: b });
    case 'photo':
      return CM.P.photo({ ...o, collector: a, emitter: b });
    case 'ecap':
    case 'buzzer':
      return CM.P[type]({ ...o, plus: a, minus: b });
    case 'dip':
    case 'zif':
      return CM.P[type]({ ...o, pin1: a });
    case 'relay':
      return CM.P.relay({ ...o, pin1: a });
    case 'dipsw':
      return CM.P.dipsw({ ...o, pin1: a, state: item.state.map(position => position === 'on') });
    case 'terminal':
    case 'header':
    case 'rgbled':
      return CM.P[type]({ ...o, from: a });
    case 'tact':
      if (record.internal) {
        requireField(record.internal.every(([a, b]) => nets[a - 1] === nets[b - 1]) &&
          nets[0] !== nets[2] && nets[0] && nets[2], 'SWITCH_PAIRS', path + '/nets',
          id + ' needs four nets in physical order [A,A,B,B]. Only pressing the switch should join A and B.');
        o.nets = [nets[0], nets[2]];
      }
      requireField(
        ['right', 'down'].includes(dir),
        'PLACEMENT',
        path,
        'Use right or down for the switch pairs.',
      );
      return CM.P.tact({ ...o, at: a, vertical: dir === 'down' });
    case 'trimpot':
    case 'to92':
      requireField(
        holes[2].every((v, i) => v === 2 * b[i] - a[i]),
        'PIN_SPACING',
        path,
        'Place all three pins in order at the same pitch.',
      );
      return CM.P[type]({ ...o, pins: holes, names: record.pins || o.names });
    default:
      throw new InvalidProject('UNKNOWN_MODEL', path, 'No approved renderer for ' + type);
  }
}

function resolve(input, catalog) {
  const board = lookup(catalog, 'boards', input.board.id, input.board.revision, '/board');
  requireField(
    board.pitch === CM.PITCH &&
      ['green', 'phenolic', 'blue'].includes(board.style) &&
      [board.cols, board.rows].every((n) => Number.isInteger(n) && n > 0 && n <= 128) &&
      board.widthMM > (board.cols - 1) * CM.PITCH &&
      board.heightMM > (board.rows - 1) * CM.PITCH,
    'BOARD_DIMENSIONS',
    '/board',
    'Check hole count, outline, pitch and board finish.',
  );
  const grid = CM.grid(board.cols, board.rows);
  function point(name) {
    const p = parseHole(name);
    requireField(
      p[0] < board.cols && p[1] < board.rows,
      'OUT_OF_BOUNDS',
      '/board',
      name + ' is outside this board.',
    );
    return p;
  }
  const ids = new Set();
  for (const item of [
    ...input.parts,
    ...(input.wires || []),
    ...(input.rails || []),
    ...(input.extras || []),
  ]) {
    requireField(!ids.has(item.id), 'DUPLICATE_ID', '/', 'Duplicate item ' + item.id);
    ids.add(item.id);
  }
  const parts = input.parts.map((item, i) => {
    const path = '/parts/' + i;
    const record = lookup(catalog, 'parts', item.part, item.revision, path + '/part');
    const resolved = resolvePart(item, record, point, path);
    for (const pin of resolved.pins) {
      requireField(pin.c >= 0 && pin.r >= 0 && pin.c < board.cols && pin.r < board.rows,
        'OUT_OF_BOUNDS', path + '/holes', item.id + ' extends off the board. Move or rotate it.');
    }
    return {
      ...resolved,
      part: item.part,
      revision: item.revision,
      bodyMM: record.bodyMM && { ...record.bodyMM },
      ...(record.package && { package: record.package }),
      orderCode: record.mpn || record.sku,
      status: record.status,
      description: record.description || record.value || record.chipLabel || record.type,
    };
  });
  const byId = new Map(parts.map((p) => [p.id, p]));
  const occupied = new Set();
  for (const p of parts.filter((part) => part.type === 'nano')) {
    const spec = catalog.parts[p.part];
    const [a, b] = p.hosts.map(id => byId.get(id));
    requireField([a, b].every(h => h && h.type === 'fhdr' &&
      spec.sockets.some(ref => ref.id === h.part && ref.revision === h.revision) &&
      h.pins.length === 15 && !occupied.has(h.id)), 'MODULE_HOSTS', '/parts',
      p.id + ' requires two free 1 × 15 female headers.');
    const x = a.pins[1].c - a.pins[0].c, y = a.pins[1].r - a.pins[0].r;
    const distance = spec.rowSpacingMM / CM.PITCH;
    requireField(a.pins.every((q, i) => b.pins[i].c === q.c - y * distance &&
      b.pins[i].r === q.r + x * distance), 'MODULE_SPACING', '/parts',
      p.id + ' needs parallel rows six intervals apart. Start both at the USB end, D12 row first.');
    p.mount = { x, y, c: (a.pins[0].c + b.pins[14].c) / 2, r: (a.pins[0].r + b.pins[14].r) / 2 };
    for (const [i, q] of [...a.pins, ...b.pins].entries()) {
      const name = spec.pins[i];
      const signal = name === 'GND2' ? 'GND' : name === 'RESET2' ? 'RESET' : name;
      requireField(q.n.startsWith('nc_') || q.n === signal, 'MODULE_SIGNAL', '/parts',
        p.id + ' pin ' + name + ' at ' + grid.hole(q.c, q.r) + ' needs ' + signal + ' or null.');
      q.name = name;
    }
    for (const h of [a, b]) occupied.add(h.id);
  }
  for (const p of parts.filter((p) => p.type === 'chip')) {
    const host = byId.get(p.into),
      spec = lookup(catalog, 'parts', p.part, p.revision, '/parts');
    requireField(
      host &&
        host.frame &&
        (host.socket || host.type === 'zif') &&
        !occupied.has(p.into) &&
        (!spec.sockets || spec.sockets.some((s) => s.id === host.part && s.revision === host.revision)) &&
        (spec.rowSpacingMM ? spec.rowSpacingMM / CM.PITCH : spec.width) === host.frame.w &&
        (host.type === 'zif' ? p.n <= host.frame.n : p.n === host.frame.n),
      'INVALID_SOCKET',
      '/parts',
      p.id + ' needs one compatible, empty socket.',
    );
    occupied.add(p.into);
  }

  function route(names) {
    requireField(
      !names.some((name, i) => name === names[i - 1]),
      'INVALID_SEGMENT',
      '/',
      'Remove consecutive duplicate holes from the route.',
    );
    return names.map(point);
  }
  const wires = (input.wires || []).map((w) => CM.P.wire({ ...w, path: route(w.path) }));
  const bridges = (input.bridges || []).map(([a, b]) => ({ a: point(a), b: point(b) }));
  const links = (input.links || []).map((l) => ({ path: route(l.path), what: l.what || 'Folded lead' }));
  const rails = (input.rails || []).map((r) => ({ ...r, label: r.net + ' rail', paths: r.paths.map(route) }));
  const extras = (input.extras || []).map((e, i) => {
    const record = lookup(catalog, 'parts', e.part, e.revision, '/extras/' + i);
    requireField(
      ['uno', 'lcd1602', 'module'].includes(record.type),
      'UNKNOWN_MODEL',
      '/extras/' + i,
      'Use a supported off-board module.',
    );
    const drawing = record.type === 'module' ? {
      size: [record.bodyMM.length, record.bodyMM.width],
      title: record.description, text: record.marking,
      headers: record.headers.map((header) => ({ ...header, kind: record.connector })), blocks: record.blocks,
    } : {};
    return { ...e, ...drawing, type: record.type, description: record.description, orderCode: record.mpn || record.sku,
      ...(record.bodyMM && { bodyMM: { ...record.bodyMM } }) };
  });
  const end = (e) => (e.hole ? { hole: point(e.hole) } : { ...e });
  const jumpers = (input.jumpers || []).map((j) => ({ ...j, from: end(j.from), to: end(j.to) }));
  const steps = instructions(input, byId, wires, rails, grid);
  const mappedJumpers = checkJumpers(extras, jumpers, parts, catalog, input.steps, occupied);
  return {
    schemaVersion: 1,
    revision: input.revision,
    source: input.source,
    mode: input.mode,
    meta: { id: input.id, title: input.title, brand: input.title, sub: 'Revision ' + input.revision },
    board: { ...board, id: input.board.id },
    supplies: (input.supplies || []).map((s) => ({ ...s })),
    parts,
    wires,
    bridges,
    links,
    rails,
    extras,
    jumpers,
    mappedJumpers,
    steps,
    solder: { ...input.solder },
  };
}

// For the registered modules every external contact has a signal and a
// connector gender. Historical local fixtures have no such declarations.
function checkJumpers(extras, jumpers, parts, catalog, steps, occupied) {
  if (!jumpers.length && !extras.length) return false;
  if (extras.some(e => !catalog.parts[e.part].connector)) return false;
  const index = new Map(steps.map((s, i) => [s.id, i]));
  const used = new Set();
  for (const e of extras) {
    requireField(steps[index.get(e.step)]?.phase === 'finish', 'MODULE_ORDER', '/extras',
      e.id + ' must be connected after the unpowered check.');
  }
  function endpoint(t, step, path) {
    let name, signal, connector;
    if (t.hole) {
      const [c, r] = t.hole;
      const host = parts.find(p => p.type === 'fhdr' && p.pins.some(q => q.c === c && q.r === r));
      requireField(host && !occupied.has(host.id), 'JUMPER_HEADER', path, 'Use a free female header contact.');
      name = host.id + ':' + c + ',' + r;
      signal = host.pins.find(q => q.c === c && q.r === r).n;
      connector = 'female';
    } else {
      const mod = extras.find(e => e.id === t.extra);
      requireField(mod, 'UNKNOWN_MODULE', path, 'No module ' + t.extra);
      const spec = catalog.parts[mod.part];
      requireField(spec.pins.includes(t.pin), 'UNKNOWN_PIN', path, 'Unknown pin ' + t.pin + ' on ' + t.extra);
      requireField(index.get(mod.step) <= index.get(step), 'MODULE_ORDER', path, 'Place ' + mod.id + ' before its jumper.');
      name = mod.id + ':' + t.pin;
      signal = spec.signals[t.pin] || t.pin;
      connector = spec.connector;
    }
    requireField(!used.has(name), 'JUMPER_OCCUPIED', path, 'Already connected ' + name);
    used.add(name);
    return { signal: signal === 'VCC' ? '5V' : signal, plug: connector === 'male' ? 'F' : 'M' };
  }
  for (const [i, j] of jumpers.entries()) {
    const path = '/jumpers/' + i;
    requireField(steps[index.get(j.step)]?.phase === 'finish', 'MODULE_ORDER', path, 'Add jumpers after checking the board.');
    const a = endpoint(j.from, j.step, path), b = endpoint(j.to, j.step, path);
    const kind = [a.plug, b.plug].sort().reverse().join('-');
    requireField((j.kind || 'M-M') === kind, 'JUMPER_KIND', path, j.sig + ' needs a ' + kind + ' jumper.');
    requireField(a.signal === b.signal && a.signal === (j.sig === 'VCC' ? '5V' : j.sig),
      'JUMPER_SIGNAL', path, j.sig + ' does not match ' + a.signal + ' and ' + b.signal + '. Check the pin map.');
  }
  return jumpers.length > 0;
}

// Seated devices inherit their hosts' contacts without adding solder joints.
// Resolve them identically for the catalogue, pin tokens and text-only tables.
function contacts(part, byId) {
  const hosts = part.hosts || (part.into ? [part.into] : [part.id]);
  return hosts.flatMap(id => {
    const host = byId.get(id);
    return host.pins.flatMap((pin, i) => {
      // A smaller DIP at the lever end skips unused contacts in the middle.
      if (part.into && i >= part.n / 2 && i < host.pins.length - part.n / 2) return [];
      return [{ pin, ...(id !== part.id && { contact: id + '.' + (i + 1) }) }];
    });
  });
}

function pinMap(project, catalog) {
  const byId = new Map(project.parts.map(p => [p.id, p]));
  const grid = CM.grid(project.board.cols, project.board.rows);
  return new Map(project.parts.map(p => {
    const spec = lookup(catalog, 'parts', p.part, p.revision, '/parts');
    const rows = contacts(p, byId).map(({ pin, contact }, i) => ({
      ref: p.id + '.' + (i + 1), name: spec.pins?.[i] || pin.name || String(i + 1),
      net: pin.n.startsWith('nc_') ? null : pin.n, hole: grid.hole(pin.c, pin.r),
      ...(contact && { contact }),
    }));
    return [p.id, rows];
  }));
}

function instructions(input, parts, wires, rails, grid) {
  const { steps, solder } = input;
  const index = new Map(steps.map((s, i) => [s.id, i]));
  const check = steps.findIndex((s) => s.phase === 'check');
  const joints = index.get(solder.joints);
  requireField(index.size === steps.length, 'DUPLICATE_ID', '/steps', 'Use unique step IDs.');
  requireField(
    steps[0].phase === 'cover' && steps.slice(1).every((s) => s.phase !== 'cover'),
    'MISSING_COVER',
    '/steps',
    'Start with exactly one cover.',
  );
  requireField(
    check > joints && steps.filter((s) => s.phase === 'check').length === 1,
    'PRE_POWER_CHECK',
    '/steps',
    'Add one pre-power check after soldering.',
  );
  for (const name of [
    ...Object.values(solder),
    ...rails.map((r) => r.step),
    ...steps.filter((s) => s.phase === 'solder').map((s) => s.id),
  ]) {
    const i = index.get(name);
    requireField(
      i >= joints && i < check && steps[i].phase === 'solder' && steps[i].flip,
      'SOLDER_ORDER',
      '/solder',
      'Step ' + name + ' must have phase "solder" and flip true at or after ' + solder.joints +
        ' and before ' + steps[check].id + '. Assign underside rails, folds and bridges to these steps.',
    );
  }
  for (const p of [...parts.values(), ...wires]) {
    const i = index.get(p.step);
    const valid =
      p.type === 'chip' || p.type === 'nano'
        ? i > check && steps[i].phase === 'finish'
        : i > 0 && i < joints && steps[i].phase === 'place';
    requireField(valid, 'STEP_ORDER', '/steps', p.id + ' at ' + p.step +
      (p.type === 'chip' || p.type === 'nano'
        ? ' needs a finish step after ' + steps[check].id + '.'
        : ' needs an unflipped place step before ' + solder.joints + ', including insulated wires.'));
  }
  return steps.map((step, i) => {
    const path = '/steps/' + i;
    requireField(
      step.phase === 'cover' ||
        (step.phase === 'place' && i < joints && !step.flip) ||
        (step.phase === 'finish' && i > check && !step.flip) ||
        ['solder', 'check'].includes(step.phase),
      'STEP_ORDER',
      path,
      'Place components first, then solder, check and return to the component side for finish steps.',
    );
    requireField(
      !/[{}]/.test(step.say.replace(/\{[^{}]+\}/g, '')),
      'UNKNOWN_PIN',
      path + '/say',
      'Use complete pin references such as {R1.1}.',
    );
    const say = step.say.replace(/\{([^{}]+)\}/g, (token, key) => {
      if (['joints', 'bridges', 'folds'].includes(key)) return token;
      const match = /^([\w-]+)\.(\d+)$/.exec(key);
      const p = match && parts.get(match[1]);
      const pin = p && contacts(p, parts)[Number(match[2]) - 1]?.pin;
      requireField(pin, 'UNKNOWN_PIN', path + '/say', 'Check pin reference ' + token);
      return grid.H(pin.c, pin.r);
    });
    return {
      ...step,
      phase: step.phase === 'check' ? 'solder' : step.phase,
      say: '<p>' + say.split('\n').join('</p><p>') + '</p>',
    };
  });
}

function checkFoldSources(project, report) {
  const { hole } = CM.grid(project.board.cols, project.board.rows);
  const leads = new Map();
  for (const part of project.parts) {
    if (!['res', 'cap', 'ecap', 'led', 'rgbled', 'ntc', 'photo', 'to92', 'buzzer'].includes(part.type)) continue;
    part.pins.forEach((pin, i) => {
      const at = hole(pin.c, pin.r);
      leads.set(at, { id: part.id, pin: i + 1, hole: at });
    });
  }
  const keepLong = [];
  project.links.forEach((link, i) => {
    const at = hole(...link.path[0]);
    if (leads.has(at)) {
      keepLong.push(leads.get(at));
      leads.delete(at);
    } else {
      report.errors.push({ code: 'FOLD_SOURCE', path: '/links/' + i + '/path', hole: at,
        message: 'A fold must start at a distinct bendable component lead.',
        fix: 'Start at a free long lead. Use a bare underside rail for a socket, header, switch or terminal.' });
    }
  });
  report.instructions = { keepLong };
  if (project.links.length) report.checks.push('folded lead sources');
  if (keepLong.length) {
    const list = keepLong.map(p => p.id + ' pin ' + p.pin + ' at ' + p.hole).join(', ');
    const step = project.steps.find(s => s.id === project.solder.joints);
    step.say = '<p><b>Keep these leads long for folding</b> · ' + list + '.</p>' + step.say;
  }
}

// Recheck the saved text on every revision, including publication. A change
// diff alone cannot catch edited prose or a conflict from a previous edit.
function checkSounderInstructions(input, project, result) {
  const sounders = project.parts.filter(p => p.type === 'buzzer' && p.bodyMM);
  if (!sounders.length) return;
  const { hole } = CM.grid(project.board.cols, project.board.rows);
  const at = pin => hole(pin.c, pin.r);
  const parts = new Map(project.parts.map(p => [p.id, p]));
  const coordinate = (token, name, number) => {
    const pin = parts.get(name)?.pins[Number(number) - 1];
    return pin ? at(pin) : token;
  };
  const check = (value, path, step) => {
    if (!value) return;
    const text = value.replace(/\{([\w-]+)\.(\d+)\}/g, coordinate);
    const candidates = sounders.filter(p => p.step === step.id);
    for (const sentence of text.split(/(?<=[.!?])\s+|\n/)) {
      const named = sounders.filter(p => new RegExp('\\b' + p.id + '\\b', 'i').test(sentence));
      const explicit = /\b(?:buzzer|sounder)\b/i.test(sentence);
      const targets = named.length ? named : explicit && sounders.length === 1 ? sounders : candidates;
      if (targets.length !== 1 || (!named.length && !explicit && /\b(?:led|capacitor|terminal|supply)\b/i.test(sentence))) continue;
      const [part] = targets;
      const holes = part.pins.map(at);
      // A warning about an old part or placement is not a direction to use it.
      const negated = match => /\b(?:avoid|never|do not|don't|not|instead of)\s+(?:(?:use|fit|install|put|putting|connect|place|the|a|its)\s+)*$/i
        .test(sentence.slice(0, match.index));
      const conflict = (message) => {
        result.errors.push({ code: 'INSTRUCTION_CONFLICT', path, message,
          fix: 'Use the ' + part.bodyMM.width + ' mm sounder. Write positive at {' + part.id +
            '.1} (' + holes[0] + ') and negative at {' + part.id + '.2} (' + holes[1] + ').' });
      };
      for (const match of sentence.matchAll(/\b(\d+(?:\.\d+)?)\s*mm\s+(?:(?:active|magnetic)\s+)?(?:buzzer|sounder)\b/gi)) {
        if (!negated(match) && Number(match[1]) !== part.bodyMM.width) conflict(part.id + ' has a different body diameter.');
      }
      for (const match of sentence.matchAll(/\b(plus|positive|minus|negative)\b(?:\s+(?:pin|lead|leg|goes|now|connects|at|to|in|into|is|on|hole|must|be))*\s*[:=]?\s*([A-Z]{1,2}-\d+)\b/gi)) {
        const pin = /^(plus|positive)$/i.test(match[1]) ? 0 : 1;
        if (!negated(match) && match[2].toUpperCase() !== holes[pin]) conflict(part.id + ' ' + match[1] + ' belongs at ' + holes[pin] + '.');
      }
    }
  };
  input.steps.forEach((step, i) => {
    for (const field of ['title', 'say', 'tip']) check(step[field], '/steps/' + i + '/' + field, step);
  });
  result.checks.push('explicit sounder diameter and polarity callouts');
}

// All HTML here is generated from validated data. Projects cannot supply tables or markup.
function addManualDetails(project, result, catalog) {
  const { steps, solder, bridges, rails, board } = project;
  const grid = CM.grid(board.cols, board.rows);
  const hole = (q) => grid.hole(...q);
  const cover = steps[0];
  cover.say +=
    '<p><b>Layout checked</b> · ' +
    board.cols +
    ' × ' +
    board.rows +
    ' holes. Check physical parts and ratings before soldering.</p>';
  for (const warning of result.warnings) cover.say += '<p>' + warning.message + '</p>';
  cover.tables = [
    {
      title: 'Bill of materials',
      open: false,
      head: ['Qty', 'Part', 'References'],
      rows: result.bom.parts.map((g) => [g.quantity, [g.description, g.orderCode].filter(Boolean).join(' · '), g.items.join(', ')]),
    },
    {
      title: 'What was checked',
      open: false,
      head: ['Scope', 'Checks'],
      rows: [...result.checks.map((c) => ['Checked', c]), ...result.skipped.map((c) => ['Skipped', c])],
    },
  ];
  const shopping = [
    ['Board', 1, [board.description || board.id, board.sku].filter(Boolean).join(' · ')],
    ...result.bom.wires.map((w) => ['Insulated', 1, w.id + ' · ' + w.cutMM + ' mm with stripped ends']),
    ...result.bom.rails.map((r) => ['Bare wire', 1, r.id + ' · about ' + r.cutMM + ' mm total (' +
      r.lengthMM + ' mm route + ' + r.trimMM + ' mm for trimming)']),
    ...['M-M', 'M-F', 'F-F'].flatMap(kind => {
      const count = result.bom.jumpers.filter(j => j.kind === kind).length;
      return count ? [['Jumper', count, kind + ' Dupont']] : [];
    }),
    ...result.bom.supplies.map((s) => [s.kind, s.quantity, s.description]),
  ];
  cover.tables.push({ title: 'Board, wire and supplies', open: false, head: ['Kind', 'Qty', 'Item'], rows: shopping });
  const pins = pinMap(project, catalog);
  for (const step of steps) {
    step.say = step.say.replace(/\{joints\}/g, String(result.bom.joints));
    const tables = step.tables || [];
    const placements = project.parts.filter(p => p.step === step.id).flatMap(p => pins.get(p.id));
    if (placements.length) tables.push({
      title: 'Pin locations', head: ['Pin', 'Name', 'Hole', 'Net'], mono: [0, 2],
      open: false, textOpen: true,
      rows: placements.map(p => [p.ref, p.name, p.hole, p.net || 'Unused']),
    });
    if (step.id === (solder.bridges || solder.joints) && bridges.length)
      tables.push({
        title: 'Bridges',
        head: ['From', 'To'],
        mono: [0, 1],
        rows: bridges.map((b) => [hole(b.a), hole(b.b)]),
      });
    for (const rail of rails.filter((r) => r.step === step.id)) {
      const rows = rail.paths.map((p) => [p.map(hole).join(' → ')]);
      tables.push({ title: rail.label, head: ['Route through these holes'], mono: [0], rows });
    }
    if (tables.length) step.tables = tables;
  }
}

function billOfMaterials(project) {
  const groups = new Map();
  for (const p of [...project.parts, ...project.extras]) {
    const key = p.part + '@' + p.revision;
    if (!groups.has(key))
      groups.set(key, {
        part: p.part,
        revision: p.revision,
        description: p.description || p.type,
        ...(p.orderCode && { orderCode: p.orderCode }),
        items: [],
      });
    groups.get(key).items.push(p.id);
  }
  return {
    board: project.board.id,
    boardRevision: project.board.revision,
    supplies: project.supplies,
    parts: [...groups.values()].map((g) => ({ ...g, quantity: g.items.length })),
    joints: project.parts.reduce((n, p) => n + p.pins.length, project.wires.length * 2),
    bridges: project.bridges.length,
    folds: project.links.length,
    wires: project.wires.map((w) => ({ id: w.id, cutMM: CM.cutMM(w.path) })),
    jumpers: project.jumpers.map((j) => ({ signal: j.sig, kind: j.kind || 'M-M' })),
    rails: project.rails.map((r) => ({
      id: r.id,
      ...CM.railLengths(r.paths),
    })),
  };
}

module.exports = { checkJSON, checkProject, checkResolved, parseHole, pinMap };
