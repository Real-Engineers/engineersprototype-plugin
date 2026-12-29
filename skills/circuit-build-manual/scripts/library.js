'use strict';

// Local, data-only example pack. The checker also supports the original v1 records.
const { checkProject, pinMap } = require('./project');
const pilot = {
  ...require('../library/batch-1.json'),
  legacy: require('./records.json'),
  patterns: require('../library/patterns.json'),
  builds: {
    B01: {
      ...require('../examples/555-blinker/reference.json'),
      project: require('../examples/555-blinker/project.json'),
    },
  },
};
const folders = {
  B02: 'power-indicator', B03: 'button-lights', B04: '555-one-shot', B05: 'buzzer-driver',
  B06: 'nano-traffic-light', B07: 'uno-lcd-counter', B08: 'ic-tester-5x7',
};
const starter = require('./starter');
// Lab parts serve the website and layout checks, not the pinned MCP catalogue.
const labs = require('../library/labs.json');
const sensing = require('../library/batch-5.json');
const { P31, P32, ...laterParts } = starter.parts;
const originalParts = Object.fromEntries(Object.entries(laterParts).filter(([id]) => !Object.hasOwn(labs, id) && !Object.hasOwn(sensing, id)));
const snapshot = {
  ...starter,
  parts: originalParts,
  legacy: pilot.legacy,
  patterns: { ...pilot.patterns, ...require('../library/starter-patterns.json') },
  builds: { ...pilot.builds },
};
for (const [id, folder] of Object.entries(folders)) {
  snapshot.builds[id] = {
    ...require('../examples/' + folder + '/reference.json'),
    project: require('../examples/' + folder + '/project.json'),
  };
}
// Optional worked edits participate in discovery, not the original build's
// release dependencies. They never replace the revision used for rebuilds.
snapshot.edits = {
  B05: require('../examples/buzzer-driver/small-buzzer.json'),
  B08: require('../examples/ic-tester-5x7/feedback.json'),
};
const adapter = require('../examples/ic-tester-5x7/adapter.json');
const buffered = {
  ...snapshot,
  snapshot: 'starter-2026-12-22',
  parts: { ...snapshot.parts, P31, P32: { ...P32, assembly: adapter } },
  builds: {
    ...snapshot.builds,
    B08: {
      ...require('../examples/ic-tester-5x7/buffered-reference.json'),
      project: require('../examples/ic-tester-5x7/buffered.json'),
    },
  },
  edits: { ...snapshot.edits, B08: require('../examples/ic-tester-5x7/buffered-feedback.json') },
};
// Later reference builds use only parts that are already pinned above.
const laterFolders = {
  B09: '555-alternating-flasher', B10: 'dc-polarity-indicator', B11: 'push-to-light', B12: '555-memory-lamp',
  B13: '555-pause-flasher', B14: 'both-buttons-light', B15: 'either-button-light', B16: 'intermittent-beeper',
};
// B01@3 and B04@2 correct the pre-power check only. Their layouts are unchanged, so projects saved
// from the previous revisions still resolve through the legacy records.
const { B01, B04 } = buffered.builds;
const timed = {
  ...buffered,
  snapshot: 'starter-2026-12-25',
  legacy: { ...buffered.legacy, builds: { B01, B04 } },
  builds: {
    ...buffered.builds,
    B01: {
      ...require('../examples/555-blinker/reference-3.json'),
      project: require('../examples/555-blinker/revision-3.json'),
    },
    B04: {
      ...require('../examples/555-one-shot/reference-2.json'),
      project: require('../examples/555-one-shot/revision-2.json'),
    },
  },
};
for (const [id, folder] of Object.entries(laterFolders)) {
  timed.builds[id] = {
    ...require('../examples/' + folder + '/reference.json'),
    project: require('../examples/' + folder + '/project.json'),
  };
}
// The sensing builds pin the batch 5 parts and the trimpot that began as a lab part. Earlier snapshots stay unchanged.
const sensingFolders = {
  B17: 'warm-cool-indicator', B18: 'drawer-alarm', B19: 'slow-beacon',
};
const sensed = {
  ...timed,
  snapshot: 'starter-2026-12-29',
  parts: { ...timed.parts, P34: labs.P34, ...sensing },
  builds: { ...timed.builds },
};
for (const [id, folder] of Object.entries(sensingFolders)) {
  sensed.builds[id] = {
    ...require('../examples/' + folder + '/reference.json'),
    project: require('../examples/' + folder + '/project.json'),
  };
}
// These builds reuse parts that are already pinned above.
const deskFolders = {
  B20: 'heads-or-tails', B21: 'one-button-lamp', B22: 'quick-draw', B23: 'box-telltale',
};
const current = { ...sensed, snapshot: 'starter-2026-12-30', builds: { ...sensed.builds } };
for (const [id, folder] of Object.entries(deskFolders)) {
  current.builds[id] = {
    ...require('../examples/' + folder + '/reference.json'),
    project: require('../examples/' + folder + '/project.json'),
  };
}

function normalize(value) {
  return value.toLowerCase().replace(/[µμ]/g, 'u').replace(/Ω|ω|ohms?/gi, 'ohm')
    .replace(/×/g, 'x').replace(/[\s-]/g, '');
}

// Counts and connector gender describe the requested strip. A part number
// containing the same digit, or "male" inside "female", is not a size match.
function headerConflict(query, record) {
  if (record.type !== 'header') return;
  const row = /\b(\d+)\s*[x×]\s*(\d+)\b/i.exec(query);
  const pins = /\b(\d+)[ -]*pins?\b/i.exec(query);
  const gender = /\b(female|male)\b/i.exec(query)?.[1].toLowerCase();
  if ((row && (Number(row[1]) !== 1 || Number(row[2]) !== record.n)) ||
      (pins && Number(pins[1]) !== record.n) || (gender && gender !== record.connector)) {
    return 'Available strip is 1 × ' + record.n + ' with ' + record.connector + ' contacts.';
  }
}

function references(kind, record) {
  if (kind === 'builds') {
    const { board, parts, extras = [] } = record.project;
    return [board, ...record.patterns, ...[...parts, ...extras].map((p) => ({ id: p.part, revision: p.revision }))];
  }
  if (kind === 'patterns') return Object.values(record.parts).map((p) => ({ id: p.part, revision: p.revision }));
  if (kind === 'parts' && record.assembly)
    return references('builds', { project: record.assembly, patterns: [] });
  return record.sockets || [];
}

const filled = value => typeof value === 'string' && value.trim().length > 0;

function createLibrary(data = current) {
  const index = new Map();
  for (const kind of ['boards', 'parts', 'patterns', 'builds']) {
    for (const [id, record] of Object.entries(data[kind])) {
      if (index.has(id)) throw new Error('Duplicate library ID ' + id);
      const connector = record.type === 'header' ? { connector: record.kind } : {};
      index.set(id, { ...record, ...connector, id, kind });
    }
  }

  function available(record, drafts, seen = new Set()) {
    if (!record || record.status === 'withdrawn') return false;
    if (record.status === 'draft' && !drafts) return false;
    if (record.status === 'reviewed') {
      const review = record.review;
      const scope = { boards: 'dimensions', parts: 'dimensions', builds: 'circuit', patterns: 'pattern' }[record.kind];
      if (!filled(review?.reviewer) || !filled(review.date) || review.revision !== record.revision ||
          !Array.isArray(review.scope) || !review.scope.includes(scope) || !filled(review.evidence) ||
          (record.kind === 'builds' && (!filled(review.preparedBy) ||
            review.reviewer.trim().toLowerCase() === review.preparedBy.trim().toLowerCase())))
        return false;
    } else if (record.status !== 'draft') return false;
    if (seen.has(record.id)) return true;
    seen.add(record.id);
    return references(record.kind, record).every(({ id, revision }) => {
      const ref = index.get(id);
      return ref?.revision === revision && available(ref, drafts, seen);
    });
  }

  // Return copies. A caller editing a template never modifies the snapshot.
  function get(id, { revision, drafts = false } = {}) {
    const record = index.get(id);
    if (!record) throw new Error('Unknown library ID ' + id);
    if (revision !== undefined && record.revision !== revision) {
      const old = data.legacy?.[record.kind]?.[id];
      if (old && revision === old.revision)
        return structuredClone({ ...old, id, kind: record.kind, status: 'superseded' });
      throw new Error('Unknown revision ' + id + '@' + revision);
    }
    if (record.status === 'withdrawn') throw new Error(id + ' withdrawn. ' + record.reason);
    if (!available(record, drafts)) throw new Error(id + ' or a dependency is unavailable for this review scope.');
    const result = structuredClone(record);
    result.snapshot = data.snapshot;
    if (['parts', 'boards'].includes(record.kind)) {
      result.sourcedOn = record.sourcedOn || data.sourcedOn;
      result.rights = record.rights ?? data.rights;
      result.units = structuredClone(data.units);
      if (record.kind === 'parts' && record.type !== 'footprint' && record.placementSupported !== false) {
        // A dimensions review cannot release holes, steps or nets taken from a draft.
        const includeDrafts = drafts && record.status === 'draft';
        const examples = [];
        for (const [key, build] of Object.entries(data.builds)) {
          if (!available(index.get(key), includeDrafts)) continue;
          examples.push(build.project);
          const edit = data.edits?.[key];
          if (includeDrafts && edit?.source?.id === key && edit.source.revision === build.revision &&
              [...edit.parts, ...(edit.extras || [])].every(item =>
                index.get(item.part)?.revision === item.revision && available(index.get(item.part), true)))
            examples.push(edit);
        }
        for (const part of index.values()) {
          if (part.assembly && available(part, includeDrafts)) examples.push(part.assembly);
        }
        const fragment = examples.flatMap(p => [...p.parts, ...(p.extras || [])])
          .find(p => p.part === id && p.revision === record.revision);
        result.sample = fragment ? structuredClone(fragment) : { part: id, revision: record.revision };
      }
    }
    return result;
  }

  function search(query = '', { kind, drafts = false } = {}) {
    const term = normalize(query);
    const hits = [];
    for (const record of index.values()) {
      if ((kind && record.kind !== kind) || !available(record, drafts)) continue;
      if (headerConflict(query, record)) continue;
      const keys = [record.id, record.mpn, record.sku].filter(Boolean).map(normalize);
      const names = [record.description, ...record.aliases].map(normalize);
      if (record.type === 'header') names.push(record.n + 'pinheader');
      const rank = keys.includes(term) ? 0 : names.includes(term) ? 1 :
        [...keys, ...names].some((s) => s.includes(term)) ? 2 : -1;
      if (rank >= 0) hits.push({ rank, record });
    }
    return hits.sort((a, b) => a.rank - b.rank || a.record.id.localeCompare(b.record.id))
      .map(({ record: { id, revision, kind, description, status } }) => ({ id, revision, kind, description, status }));
  }

  // Keep tracing after a withdrawal so operators can find affected manuals.
  // Optional worked edits participate in discovery only.
  function dependencies(id, includeEdits = false) {
    const found = new Map();
    function collect(record) {
      const refs = references(record.kind, record).slice();
      const edit = includeEdits && record.kind === 'builds' && data.edits?.[record.id];
      if (edit) refs.push(...references('builds', { project: edit, patterns: [] }));
      for (const ref of refs) {
        const key = ref.id + '@' + ref.revision;
        if (found.has(key)) continue;
        found.set(key, { id: ref.id, revision: ref.revision });
        const child = index.get(ref.id);
        if (child?.revision === ref.revision) collect(child);
      }
    }
    const root = index.get(id);
    if (root) collect(root);
    return [...found.values()];
  }

  function affectedBuilds(id, revision) {
    return [...index.values()].filter((record) => record.kind === 'builds' &&
      dependencies(record.id, true).some((r) => r.id === id && r.revision === revision))
      .map((r) => ({ id: r.id, revision: r.revision }));
  }

  // A module's child parts sit on its own board. Discovery may include an
  // alternative worked placement, while release eligibility never depends on it.
  function boardsFor(buildId, id, revision) {
    const build = data.builds[buildId];
    const boards = new Set();
    const seen = new Set();
    function visit(project) {
      if (!project || seen.has(project)) return;
      seen.add(project);
      for (const item of [...project.parts, ...(project.extras || [])]) {
        if (item.part === id && item.revision === revision) boards.add(project.board.id);
        const part = data.parts[item.part];
        if (part?.revision === item.revision) visit(part.assembly);
      }
    }
    visit(build.project);
    visit(data.edits?.[buildId]);
    return [...boards];
  }

  function rebuild(id, options) {
    const build = get(id, options);
    if (build.kind !== 'builds' || build.project.revision !== build.revision)
      throw new Error('Expected a matching reference build revision.');
    const { project, report } = checkProject({ ...build.project, source: { id, revision: build.revision } }, data);
    const pins = project ? [...pinMap(project, data).values()].flat() : [];
    return { build, report, pins };
  }

  function insertPattern(input, ref, { bindings, placements }, options) {
    const pattern = get(ref.id, { ...options, revision: ref.revision });
    if (pattern.kind !== 'patterns' || !ref.revision) throw new Error('Pin a pattern revision.');
    function requireKeys(given, expected, name) {
      if (!given || Object.keys(given).length !== Object.keys(expected).length ||
          !Object.keys(expected).every((key) => Object.hasOwn(given, key)))
        throw new Error('Supply exactly these ' + name + ' keys: ' + Object.keys(expected).join(', '));
    }
    requireKeys(bindings, pattern.ports, 'binding');
    requireKeys(placements, pattern.parts, 'placement');
    const bound = Object.values(bindings);
    if (bound.some((v) => typeof v !== 'string' || !v) || new Set(bound).size !== bound.length)
      throw new Error('Bind the ports to distinct named nets.');

    const candidate = structuredClone(input);
    const original = data.builds[input.id];
    if (!candidate.source && original?.project?.id === input.id)
      candidate.source = { id: input.id, revision: original.revision };
    candidate.revision++;
    const used = [...candidate.parts, ...(candidate.wires || []), ...(candidate.rails || []), ...(candidate.extras || [])];
    const ids = new Set(used.map((p) => p.id));
    const nets = new Set([...bound, ...used.flatMap((p) => p.nets || [p.net]), ...(candidate.jumpers || []).map((j) => j.sig)]);
    function allocate(set, prefix, start) {
      let i = start;
      while (set.has(prefix + (i || ''))) i++;
      const key = prefix + (i || '');
      set.add(key);
      return key;
    }
    const mapped = { ...bindings };
    for (const name of pattern.privateNets || []) mapped[name] = allocate(nets, name, 0);
    const instances = {};
    for (const [role, { part, revision, prefix, numbered = true, nets, into, hosts }] of Object.entries(pattern.parts)) {
      const placement = placements[role];
      if (!placement || Object.keys(placement).some((k) => !['holes', 'step', 'dir'].includes(k)))
        throw new Error('Use only holes, step and direction for ' + role);
      const id = allocate(ids, prefix, numbered ? 1 : 0);
      const item = { id, part, revision, ...structuredClone(placement) };
      if (nets) item.nets = nets.map(n => n === null ? null : mapped[n]);
      if (into) item.into = instances[into].id;
      if (hosts) item.hosts = hosts.map(host => instances[host].id);
      instances[role] = item;
      candidate.parts.push(item);
    }
    for (const bridge of pattern.bridges || []) {
      const pair = bridge.map((token) => {
        const [role, pin] = token.split('.');
        return instances[role].holes?.[Number(pin) - 1];
      });
      const bridges = candidate.bridges ||= [];
      if (!bridges.some(([a, b]) => (a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0])))
        bridges.push(pair);
    }
    const { report } = checkProject(candidate, data);
    return { candidate, instances, nets: mapped, report };
  }
  return { get, search, dependencies, affectedBuilds, boardsFor, rebuild, insertPattern };
}

function readSnapshot(name = current.snapshot) {
  if (name === pilot.snapshot) return structuredClone(pilot);
  if (name === snapshot.snapshot) return structuredClone(snapshot);
  if (name === buffered.snapshot) return structuredClone(buffered);
  if (name === timed.snapshot) return structuredClone(timed);
  if (name === sensed.snapshot) return structuredClone(sensed);
  if (name === current.snapshot) return structuredClone(current);
  throw Error('Unknown catalogue snapshot ' + name);
}
module.exports = { createLibrary, readSnapshot, headerConflict };

if (require.main === module) {
  const args = process.argv.slice(2);
  const drafts = args.includes('--drafts');
  const name = args.find((arg) => arg.startsWith('--snapshot='))?.slice('--snapshot='.length);
  const [command, ...terms] = args.filter((arg) => arg !== '--drafts' && !arg.startsWith('--snapshot='));
  try {
    const library = createLibrary(readSnapshot(name));
    let result;
    if (command === 'search') {
      result = library.search(terms.join(' '), { drafts });
    } else if (['get', 'rebuild'].includes(command) && terms.length === 1) {
      const match = /^([A-Z]\d+)(?:@([1-9]\d*))?$/.exec(terms[0]);
      if (!match) throw new Error('Use an ID or a pinned ID such as B01@2.');
      result = library[command](match[1], { drafts, revision: match[2] ? Number(match[2]) : undefined });
      if (result.report && !result.report.canPreview) process.exitCode = 1;
    } else {
      throw new Error('Usage: node scripts/library.js search [query] | get ID[@revision] | rebuild ID[@revision] [--drafts] [--snapshot=NAME]');
    }
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
