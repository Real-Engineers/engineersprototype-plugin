'use strict';
const CM = require('../assets/helpers.js');

// Operates on trusted, resolved engine data. Use checkProject for project JSON.
function checkLayout(P) {
  const COLS = P.board.cols,
    ROWS = P.board.rows,
    G = CM.grid(COLS, ROWS),
    hole = (c, r) => G.hole(c, r);
  const parts = P.parts || [],
    wires = P.wires || [],
    bridges = P.bridges || [],
    links = P.links || [],
    rails = P.rails || [],
    extras = P.extras || [],
    jumpers = P.jumpers || [],
    steps = P.steps || [];
  const ASBUILT = P.mode === 'asbuilt';
  const errors = [],
    warnings = [],
    nets = Object.create(null);
  const finding = (list, fallback) => {
    const seen = new Set();
    return (message, code = fallback, details = {}) => {
      if (seen.has(message)) return;
      seen.add(message);
      list.push({ code, message, ...details });
    };
  };
  const err = finding(errors, 'INVALID_PROJECT');
  const warn = finding(warnings, 'STEP_WARNING');
  const K = (c, r) => c + ',' + r,
    inGrid = (c, r) => Number.isInteger(c) && Number.isInteger(r) && c >= 0 && c < COLS && r >= 0 && r < ROWS;

  /* ---------- 1. structure ---------- */
  if (!P.meta || !P.meta.id || !P.meta.title) err('meta.id and meta.title are required', 'INVALID_METADATA');
  if (!steps.length || steps[0].phase !== 'cover')
    err('steps[0] must be the cover (phase: "cover")', 'MISSING_COVER');
  const stepIdx = Object.create(null);
  steps.forEach((s, i) => {
    if (!s.id) err('step ' + i + ' has no id');
    if (s.id in stepIdx) err('duplicate step id "' + s.id + '"', 'DUPLICATE_ID');
    stepIdx[s.id] = i;
    if (!s.title || !s.say) err('step "' + s.id + '" needs a title and say text');
  });
  const hasStep = (id, who) => {
    if (!(id in stepIdx)) err(who + ' uses unknown step "' + id + '"', 'UNKNOWN_STEP');
    else if (stepIdx[id] === 0) err(who + ' is assigned to the cover step; give it a real step');
  };
  const ids = new Set();
  parts.forEach((p) => {
    if (!p.id) err('a ' + p.type + ' part has no id');
    if (ids.has(p.id)) err('duplicate part id "' + p.id + '"', 'DUPLICATE_ID');
    ids.add(p.id);
    hasStep(p.step, 'part ' + p.id);
  });
  wires.forEach((w) => hasStep(w.step, 'wire ' + w.id));
  rails.forEach((R) => hasStep(R.step, 'rail ' + R.id));
  extras.forEach((e) => hasStep(e.step, 'extra ' + e.id));
  jumpers.forEach((j, i) => hasStep(j.step, 'jumper ' + (j.sig || i)));
  (P.under || []).forEach((w) => hasStep(w.step, 'underside wire ' + w.id));
  const S = P.solder || {};
  ['joints', 'bridges', 'folds'].forEach((k) => {
    if (S[k] !== undefined) hasStep(S[k], 'solder.' + k);
  });
  if (!ASBUILT && parts.length && S.joints === undefined)
    warn('solder.joints is not set, so no step shows the solder joints');
  if (bridges.length && S.bridges === undefined && S.joints === undefined)
    err('there are bridges but neither solder.bridges nor solder.joints names a step');
  if (links.length && S.folds === undefined && S.joints === undefined)
    err('there are folded leads (links) but neither solder.folds nor solder.joints names a step');
  const byId = Object.create(null);
  parts.forEach((p) => {
    byId[p.id] = p;
  });
  parts
    .filter((p) => p.type === 'chip')
    .forEach((p) => {
      const t = byId[p.into];
      if (!t || !t.frame)
        err('chip ' + p.id + ': into "' + p.into + '" is not a dip or zif part', 'INVALID_SOCKET');
      else {
        const n = p.n || t.frame.n;
        if (n / 2 + p.offset > t.frame.n / 2) err('chip ' + p.id + ' does not fit in ' + p.into);
        if (stepIdx[p.step] < stepIdx[t.step]) err('chip ' + p.id + ' is placed before its socket ' + p.into);
      }
    });
  const KNOWN = [
    'res',
    'diode',
    'cap',
    'ecap',
    'led',
    'ldr',
    'ntc',
    'rgbled',
    'piezo',
    'relay',
    'dipsw',
    'photo',
    'to92',
    'to220',
    'buzzer',
    'tact',
    'fhdr',
    'mhdr',
    'dip',
    'zif',
    'chip',
    'nano',
    'trimpot',
    'terminal',
    'slide',
    'crystal',
  ];
  parts.forEach((p) => {
    if (KNOWN.indexOf(p.type) < 0 && !(P.customParts && P.customParts[p.type] && P.customParts[p.type].build))
      err(
        'part ' + p.id + ' has type "' + p.type + '" but there is no built-in or customParts builder for it',
      );
  });

  /* ---------- 2. hole occupancy ---------- */
  const occ = new Map();
  const put = (c, r, net, who) => {
    if (!inGrid(c, r)) {
      err(who + ' uses a hole off the board: column ' + (c + 1) + ', row ' + (r + 1), 'OUT_OF_BOUNDS');
      return;
    }
    if (occ.has(K(c, r)))
      err('hole ' + hole(c, r) + ' is used twice: ' + occ.get(K(c, r)).who + ' and ' + who, 'HOLE_OCCUPIED', {
        hole: hole(c, r),
        items: [occ.get(K(c, r)).who, who],
        path: who.startsWith('wire ') ? '/wires/' + who.slice(5) + '/path' : '/parts/' + who + '/holes',
        fix: who.startsWith('wire ')
          ? 'Give each insulated wire end its own free hole. Join nearby occupied pads with a bridge or underside rail.'
          : 'Move one lead to a free hole and update the route.',
      });
    occ.set(K(c, r), { net, who });
  };
  parts.forEach((p) => p.pins.forEach((q) => put(q.c, q.r, q.n, p.id)));
  wires.forEach((w) => {
    if (!w.path || w.path.length < 2) {
      err('wire ' + w.id + ' needs a path of at least two holes');
      return;
    }
    const a = w.path[0],
      b = w.path[w.path.length - 1];
    put(a[0], a[1], w.net, 'wire ' + w.id);
    put(b[0], b[1], w.net, 'wire ' + w.id);
  });

  const pts = (path, who) => {
    const o = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i],
        b = path[i + 1],
        dx = Math.abs(b[0] - a[0]),
        dy = Math.abs(b[1] - a[1]);
      if (dx && dy && dx !== dy)
        err(
          who +
            ': leg ' +
            hole(a[0], a[1]) +
            ' to ' +
            hole(b[0], b[1]) +
            ' is neither straight nor a clean diagonal',
          'INVALID_SEGMENT',
          {
            items: [who], hole: hole(...a), end: hole(...b),
            fix: who.startsWith('wire ') ? 'Add a corner to follow rows and columns.'
              : 'Add a bend so each bare segment runs along a row, column or 45-degree diagonal.',
          },
        );
      const dc = Math.sign(b[0] - a[0]),
        dr = Math.sign(b[1] - a[1]),
        n = Math.max(dx, dy);
      for (let k = i ? 1 : 0; k <= n; k++) o.push([a[0] + dc * k, a[1] + dr * k]);
    }
    return o;
  };

  /* ---------- 3. top-side wires ---------- */
  const wocc = new Map();
  wires.forEach((w) => {
    if (!w.path || w.path.length < 2) return;
    for (let i = 0; i < w.path.length - 1; i++)
      if (w.path[i][0] !== w.path[i + 1][0] && w.path[i][1] !== w.path[i + 1][1])
        err(
          'wire ' + w.id + ' has a diagonal leg; flat wires run along rows and columns only',
          'WIRE_DIAGONAL',
          { items: [w.id], path: '/wires/' + w.id + '/path', hole: hole(...w.path[i]),
            end: hole(...w.path[i + 1]), fix: 'Add a right-angle bend in a free row or column.' },
        );
    const Pt = pts(w.path, 'wire ' + w.id);
    Pt.forEach(([c, r], i) => {
      const k = K(c, r);
      if (!inGrid(c, r)) err('wire ' + w.id + ' leaves the board');
      if (wocc.has(k))
        err('wires ' + wocc.get(k) + ' and ' + w.id + ' cross or touch at ' + hole(c, r), 'WIRE_CROSSING', {
          hole: hole(c, r),
          items: [wocc.get(k), w.id],
          path: '/wires/' + w.id + '/path',
          fix: 'Move the second insulated wire onto a clear row or column.',
        });
      wocc.set(k, w.id);
      if (i > 0 && i < Pt.length - 1 && occ.has(k))
        err(
          'wire ' + w.id + ' lies over hole ' + hole(c, r) + ', which ' + occ.get(k).who + ' needs',
          'WIRE_OVER_PIN',
          { items: [w.id, occ.get(k).who], hole: hole(c, r), path: '/wires/' + w.id + '/path',
            fix: 'Route the insulated wire around the occupied hole with right-angle bends.' },
        );
    });
  });

  /* ---------- 4. bodies ---------- */
  const hitPt = (f, x, y, m) =>
    f.t === 'r'
      ? x > f.x0 - m && x < f.x1 + m && y > f.y0 - m && y < f.y1 + m
      : Math.hypot(x - f.cx, y - f.cy) < f.r + m;
  const F = parts.map((p) => ({ p, f: CM.footprint(p, P.customParts) })).filter((o) => o.f);
  const sample = (f) => {
    const o = [];
    if (f.t === 'r') {
      for (let i = 0; i <= 12; i++)
        for (let j = 0; j <= 12; j++)
          o.push([f.x0 + ((f.x1 - f.x0) * i) / 12, f.y0 + ((f.y1 - f.y0) * j) / 12]);
    } else
      for (let a = 0; a < 6.3; a += 0.2)
        for (const q of [1, 0.5, 0]) o.push([f.cx + Math.cos(a) * f.r * q, f.cy + Math.sin(a) * f.r * q]);
    return o;
  };
  const report = ASBUILT ? warn : err;
  wires.forEach((w) => {
    if (!w.path) return;
    for (let i = 0; i < w.path.length - 1; i++) {
      const a = w.path[i],
        b = w.path[i + 1],
        n = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]) * 8);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          y = a[1] + ((b[1] - a[1]) * k) / n;
        F.forEach(({ p, f }) => {
          if (hitPt(f, x, y, 0.2))
            err(
              'wire ' +
                w.id +
                ' runs into the body of ' +
                p.id +
                ' near ' +
                hole(Math.round(x), Math.round(y)),
              'WIRE_OVER_BODY',
              { items: [w.id, p.id], hole: hole(Math.round(x), Math.round(y)), path: '/wires/' + w.id + '/path',
                fix: 'Move the insulated wire clear of the component body or use a separate underside route.' },
            );
        });
      }
    }
  });
  for (let i = 0; i < F.length; i++)
    for (let j = i + 1; j < F.length; j++)
      if (
        !F[i].p.hosts?.includes(F[j].p.id) && !F[j].p.hosts?.includes(F[i].p.id) &&
        (sample(F[i].f).some(([x, y]) => hitPt(F[j].f, x, y, -0.02)) ||
        sample(F[j].f).some(([x, y]) => hitPt(F[i].f, x, y, -0.02)))
      )
        report('bodies overlap: ' + F[i].p.id + ' and ' + F[j].p.id, 'BODY_OVERLAP', {
          items: [F[i].p.id, F[j].p.id],
        });
  F.forEach(({ p, f }) =>
    parts.forEach((o) => {
      if (o !== p && !p.hosts?.includes(o.id))
        o.pins.forEach((q) => {
          if (hitPt(f, q.c, q.r, -0.05))
            report(o.id + ' pin at ' + hole(q.c, q.r) + ' is under the body of ' + p.id, 'PIN_UNDER_BODY', {
              hole: hole(q.c, q.r),
              items: [o.id, p.id],
            });
        });
    }),
  );
  // An axial part spanning three or more holes lies flat, so its bare leads cover the holes between its pins.
  const flat = F.filter(({ p }) => (p.type === 'res' || p.type === 'diode') &&
    Math.abs(p.pins[1].c - p.pins[0].c) + Math.abs(p.pins[1].r - p.pins[0].r) >= 3);
  flat.forEach(({ p, f }) => {
    const [a, b] = p.pins,
      dc = b.c - a.c,
      dr = b.r - a.r;
    for (const [k, { who }] of occ) {
      const [c, r] = k.split(',').map(Number),
        t = ((c - a.c) * dc + (r - a.r) * dr) / (dc * dc + dr * dr);
      if (who === p.id || t <= 0 || t >= 1 || hitPt(f, c, r, -0.05)) continue;
      if (Math.hypot(a.c + t * dc - c, a.r + t * dr - r) < 0.25)
        report(p.id + ' lead lies over hole ' + hole(c, r) + ', which ' + who + ' needs', 'LEAD_OVER_PIN', {
          hole: hole(c, r),
          items: [p.id, who],
          path: '/parts/' + p.id + '/holes',
          fix: 'Move or turn one part so no lead crosses an occupied hole.',
        });
    }
  });
  const side = (a, b, q) => Math.sign((b.c - a.c) * (q.r - a.r) - (b.r - a.r) * (q.c - a.c));
  flat.forEach(({ p }, i) =>
    flat.slice(i + 1).forEach(({ p: o }) => {
      const [a, b] = p.pins,
        [c, d] = o.pins;
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0)
        report('leads of ' + p.id + ' and ' + o.id + ' cross', 'LEAD_CROSSING', {
          items: [p.id, o.id],
          fix: 'Move or turn one part so the bare leads stay apart.',
        });
    }),
  );
  const bx0 = (COLS - 1) / 2 - (P.board.widthMM || (COLS - 1) * CM.PITCH + 8) / CM.PITCH / 2,
    bx1 = COLS - 1 - bx0,
    by0 = (ROWS - 1) / 2 - (P.board.heightMM || (ROWS - 1) * CM.PITCH + 8) / CM.PITCH / 2,
    by1 = ROWS - 1 - by0;
  F.forEach(({ p, f }) => {
    const b = f.t === 'r' ? f : { x0: f.cx - f.r, x1: f.cx + f.r, y0: f.cy - f.r, y1: f.cy + f.r };
    if (b.x0 < bx0 - 0.05 || b.x1 > bx1 + 0.05 || b.y0 < by0 - 0.05 || b.y1 > by1 + 0.05)
      warn(
        p.id + ' hangs over the edge of the board (fine for a ZIF lever, check anything else)',
        'OVERHANG',
      );
  });

  // Rank both overlapping lenses together. Only consider adjacent leads
  // near the current anode. The bounded search never edits P.
  function suggestLedMove(pads) {
    const reach = 6;
    const candidates = [];
    const lenses = F.filter(({ p, f }) => p.type === 'led' && p.bodyMM?.flange && f.t === 'c' &&
      errors.some(e => e.code === 'BODY_OVERLAP' && e.items.includes(p.id))).slice(0, 2);
    for (const { p, f } of lenses) {
      const [a, b] = p.pins;
      if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) !== 1) continue;
      for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) {
        if (Math.abs(x) + Math.abs(y) > reach) continue;
        const c = a.c + x, r = a.r + y;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const d = c + dx, s = r + dy;
          if (!inGrid(c, r) || !inGrid(d, s) || wocc.has(K(c, r)) || wocc.has(K(d, s))) continue;
          // An empty hole may already be on a bare conductor. Reject known
          // conflicts and prefer a pad already on the intended net.
          const plus = pads(c, r), minus = pads(d, s);
          if (plus.some(pin => pin.net !== a.n) || minus.some(pin => pin.net !== b.n)) continue;
          const travel = Math.abs(x) + Math.abs(y) + Math.abs(d - b.c) + Math.abs(s - b.r);
          const score = travel + (plus.length ? 0 : 2) + (minus.length ? 0 : 2);
          candidates.push({ p, f, c, r, d, s, score });
        }
      }
    }
    const gap = (lo, v, hi) => Math.max(lo - v, v - hi, 0);
    const move = candidates.sort((a, b) => a.score - b.score).find(({ p, f, c, r, d, s }) => {
      const x = (c + d) / 2, y = (r + s) / 2;
      if (x - f.r < bx0 || x + f.r > bx1 || y - f.r < by0 || y + f.r > by1) return false;
      const near = (x0, x1, y0, y1, margin) =>
        Math.hypot(gap(x0, x, x1), gap(y0, y, y1)) < f.r + margin;
      if (F.some(({ p: other, f: body }) => other !== p && (body.t === 'r'
        ? near(body.x0, body.x1, body.y0, body.y1, 0)
        : Math.hypot(x - body.cx, y - body.cy) < f.r + body.r))) return false;
      if (parts.some(other => other !== p && other.pins.some(q => Math.hypot(x - q.c, y - q.r) < f.r))) return false;
      return !wires.some(w => w.path?.some(([u, v], i) => {
        if (!i) return false;
        const [l, t] = w.path[i - 1];
        return near(Math.min(l, u), Math.max(l, u), Math.min(t, v), Math.max(t, v), 0.2);
      }));
    });
    if (!move) return;
    const id = move.p.id, holes = [hole(move.c, move.r), hole(move.d, move.s)];
    const finding = errors.find(e => e.code === 'BODY_OVERLAP' && e.items.includes(id));
    finding.placement = { id, holes };
    finding.fix = 'Try ' + id + ' anode at ' + holes[0] + ' and cathode at ' + holes[1] +
      '. Placement only. Reroute both leads, update instructions and recheck before preview.';
  }

  /* ---------- 5. connectivity ---------- */
  if (!ASBUILT) {
    const par = new Map(),
      find = (k) => {
        if (!par.has(k)) par.set(k, k);
        let x = k;
        while (par.get(x) !== x) x = par.get(x);
        par.set(k, x);
        return x;
      },
      uni = (a, b) => par.set(find(a), find(b));
    wires.forEach((w) => {
      if (w.path && w.path.length > 1) uni(K(...w.path[0]), K(...w.path[w.path.length - 1]));
    });
    parts.forEach((p) =>
      (p.internal || []).forEach(([i, j]) => uni(K(p.pins[i].c, p.pins[i].r), K(p.pins[j].c, p.pins[j].r))),
    );
    bridges.forEach((b, i) => {
      if (Math.abs(b.a[0] - b.b[0]) + Math.abs(b.a[1] - b.b[1]) !== 1)
        err(
          'bridge ' +
            hole(...b.a) +
            ' to ' +
            hole(...b.b) +
            ' does not join neighbouring holes; use a link (folded lead) for longer hops',
          'INVALID_BRIDGE',
          { items: [hole(...b.a), hole(...b.b)], path: '/bridges/' + i,
            fix: 'Use a bridge for one grid interval along a row or column. Use bare wire for longer runs.' },
        );
      uni(K(...b.a), K(...b.b));
    });
    const bottom = [];
    links.forEach((l) => bottom.push({ path: l.path, who: 'folded lead "' + (l.what || '') + '"' }));
    rails.forEach((R) => R.paths.forEach((p) => bottom.push({ path: p, rail: R, who: 'rail ' + R.id })));
    const onBottom = new Set();
    // Diagonal bare leads can also cross halfway between holes.
    const midpoints = new Map();
    bottom.forEach(({ path, who }) => {
      const points = pts(path, who);
      points.forEach((q, i) => {
        if (!inGrid(...q)) err(who + ' leaves the board', 'OUT_OF_BOUNDS');
        onBottom.add(K(...q));
        uni(K(...points[0]), K(...q));
        if (i) {
          const prev = points[i - 1];
          const mid = K(prev[0] + q[0], prev[1] + q[1]);
          if (midpoints.has(mid)) uni(midpoints.get(mid), K(...q));
          midpoints.set(mid, K(...q));
        }
      });
    });
    links.forEach((l) => {
      const a = l.path[0],
        z = l.path[l.path.length - 1];
      if (!occ.has(K(...a)) && !occ.has(K(...z)))
        err('folded lead "' + (l.what || '') + '" does not start or end at a part lead', 'DETACHED_LINK');
    });
    bridges.forEach((b, i) =>
      [b.a, b.b].forEach((q) => {
        if (!occ.has(K(...q)) && !onBottom.has(K(...q)))
          err('bridge end ' + hole(...q) + ' is an empty pad', 'EMPTY_BRIDGE', {
            hole: hole(...q), items: [hole(...b.a), hole(...b.b)], path: '/bridges/' + i,
            fix: 'Bridge neighbouring occupied pads. Extend a bare rail to the pad or move the bridge.',
          });
      }),
    );
    const groups = new Map();
    occ.forEach((v, k) => {
      const g = find(k);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(Object.assign({ k }, v));
    });
    if (errors.some(e => e.code === 'BODY_OVERLAP'))
      suggestLedMove((c, r) => groups.get(find(K(c, r))) || []);
    const netGroup = new Map(),
      netPins = nets;
    const where = (x) => x.who + ' at ' + hole(...x.k.split(',').map(Number));
    groups.forEach((m, g) => {
      const nets = [...new Set(m.map((x) => x.net))];
      if (nets.length > 1) {
        const show = (n) => {
          const l = m.filter((x) => x.net === n).map(where);
          return (
            n + ': ' + l.slice(0, 4).join(', ') + (l.length > 4 ? ' and ' + (l.length - 4) + ' more' : '')
          );
        };
        err('SHORT: nets ' + nets.join(' + ') + ' are joined. ' + nets.map(show).join(' | '), 'SHORT', {
          nets,
          fix: 'Reroute the bare connections that join different nets.',
        });
      }
      nets.forEach((n) => {
        if (netGroup.has(n) && netGroup.get(n) !== g) {
          // Report actual connected components, including both ends of an
          // insulated wire. A plausible geometric shortcut can still short a net.
          const pieces = [groups.get(netGroup.get(n)), m].map((group) =>
            group.filter((x) => x.net === n).map((x) => ({
              item: x.who, hole: hole(...x.k.split(',').map(Number)),
            })),
          );
          err(
            'OPEN: net ' +
              n +
              ' is in separate pieces; one piece is ' +
              m
                .filter((x) => x.net === n)
                .map(where)
                .join(', '),
            'OPEN',
            {
              nets: [n], pieces,
              fix: 'After clearing shared holes and shorts, join one pad in each piece of ' + n +
                ' with an underside rail. Avoid other nets along the entire path. Recheck after routing.',
            },
          );
        }
        netGroup.set(n, g);
      });
    });
    if (P.schemaVersion) {
      bottom.forEach(({ rail, path, who }) => {
        const group = groups.get(find(K(...path[0])));
        if (!group || (rail && !group.some((pin) => pin.net === rail.net))) {
          err(who + ' does not reach its declared net', 'RAIL_NET', {
            items: [rail ? rail.id : who], path: rail ? '/rails/' + rail.id + '/paths' : '/links',
            hole: hole(...path[0]), end: hole(...path[path.length - 1]),
            fix: 'Extend the route to a pin on the intended net and keep other nets clear.',
          });
        }
      });
    }
    occ.forEach((v, k) => {
      (netPins[v.net] = netPins[v.net] || []).push(v.who + '@' + hole(...k.split(',').map(Number)));
    });
    Object.keys(netPins).forEach((n) => {
      if (netPins[n].length === 1 && !/^nc/.test(n)) {
        const hit = [...occ.entries()].find(([, v]) => v.net === n),
          [c, r] = hit[0].split(',').map(Number);
        const p = parts.find((x) => x.pins.some((q) => q.c === c && q.r === r)),
          isHeader = p && (p.type === 'fhdr' || p.type === 'mhdr' || p.type === 'terminal');
        if (!isHeader)
          warn(
            'net ' + n + ' has only one pin (' + netPins[n][0] + '). Name it nc_... if that is intended',
            'SINGLE_PIN',
          );
      }
    });
  }

  /* ---------- 6. jumpers and off-board modules ---------- */
  // Registered modules use grid coordinates for their centers. Test the
  // physical outline, including the unperforated margin around the holes.
  const outlines = [{
    label: 'the perfboard', x: (COLS - 1) / 2, z: (ROWS - 1) / 2,
    width: P.board.widthMM / CM.PITCH, depth: P.board.heightMM / CM.PITCH,
  }];
  extras.forEach((e, i) => {
    if (!e.bodyMM || !e.pos) return;
    const [x, z] = e.pos;
    const width = e.bodyMM.length / CM.PITCH, depth = e.bodyMM.width / CM.PITCH;
    for (const other of outlines) {
      if (Math.abs(x - other.x) * 2 < width + other.width &&
          Math.abs(z - other.z) * 2 < depth + other.depth) {
        err(e.id + ' overlaps ' + other.label + '.', 'MODULE_OVERLAP', {
          path: '/extras/' + i + '/pos', items: [e.id, other.label],
          fix: 'Move the module center outside the board and other module outlines. Positions use grid intervals.',
        });
      }
    }
    outlines.push({ label: e.id, x, z, width, depth });
  });
  const modules = new Map(extras.map((e) => [e.id, e]));
  const modulePins = {
    uno: /^(?:D(?:[0-9]|1[0-3])|A[0-5]|5V|3V3|GND[23]?|VIN|IOREF|RESET|AREF|SDA|SCL)$/,
    lcd1602: /^(?:GND|VCC|SDA|SCL)$/,
  };
  jumpers.forEach((j, i) => {
    [j.from, j.to].forEach((t) => {
      const who = 'jumper ' + (j.sig || i);
      if (!t) {
        err(who + ' needs both from and to');
        return;
      }
      if (t.hole) {
        const p = parts.find((x) => x.pins.some((q) => q.c === t.hole[0] && q.r === t.hole[1]));
        if (!p) err(who + ' plugs into ' + hole(...t.hole) + ', but nothing is there');
        else if (p.type !== 'fhdr' && p.type !== 'mhdr')
          err(who + ' plugs into ' + hole(...t.hole) + ', which is ' + p.id + ', not a header');
      } else if (!t.extra || !modules.has(t.extra))
        err(who + ' names unknown off-board module "' + t.extra + '"', 'UNKNOWN_MODULE');
      else {
        const mod = modules.get(t.extra);
        const known =
          mod.type === 'module'
            ? (mod.headers || []).some((h) => h.names.includes(t.pin))
            : modulePins[mod.type]?.test(t.pin);
        if (!t.pin || known === false)
          err(who + ' needs a valid pin on ' + t.extra + ', got ' + t.pin, 'UNKNOWN_PIN');
      }
    });
  });

  /* ---------- 7. step sanity ---------- */
  steps.forEach((s, i) => {
    if (!i) return;
    const kinds = new Set();
    let n = 0;
    parts.forEach((p) => {
      if (stepIdx[p.step] === i) {
        kinds.add(p.type + (p.value || ''));
        n++;
      }
    });
    wires.forEach((w) => {
      if (stepIdx[w.step] === i) {
        kinds.add('wire');
        n++;
      }
    });
    if (kinds.size > 6 && P.meta.id !== 'part-zoo')
      warn(
        'step ' +
          i +
          ' "' +
          s.title +
          '" introduces ' +
          kinds.size +
          ' different kinds of part; split it so each step has one idea',
      );
    if (n > 14 && kinds.size > 2)
      warn('step ' + i + ' "' + s.title + '" places ' + n + ' things; consider splitting it');
  });
  if (!ASBUILT) {
    let seenFlip = false;
    steps.forEach((s, i) => {
      if (s.flip) seenFlip = true;
      else if (seenFlip && parts.some((p) => stepIdx[p.step] === i && p.pins.length))
        warn(
          'step ' +
            i +
            ' "' +
            s.title +
            '" places soldered parts after the board was already flipped and soldered',
        );
    });
  }

  /* ---------- report ---------- */
  const map = [];
  {
    const SYM = {
      res: 'R',
      diode: 'D',
      cap: 'C',
      ecap: 'C',
      led: 'L',
      ldr: 'P',
      ntc: 'N',
      rgbled: 'L',
      piezo: 'B',
      relay: 'K',
      dipsw: 'S',
      photo: 'E',
      to92: 'Q',
      to220: 'Q',
      buzzer: 'B',
      tact: 'S',
      fhdr: 'H',
      mhdr: 'h',
      dip: 'U',
      zif: 'Z',
      trimpot: 'P',
      terminal: 'T',
      slide: 'S',
      crystal: 'X',
    };
    const grid = [];
    for (let r = 0; r < ROWS; r++) grid.push(new Array(COLS).fill('·'));
    wires.forEach((w) => {
      if (!w.path) return;
      for (let i = 0; i < w.path.length - 1; i++) {
        const a = w.path[i],
          b = w.path[i + 1],
          n = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        for (let k = 0; k <= n; k++) {
          const c = a[0] + Math.sign(b[0] - a[0]) * k,
            r = a[1] + Math.sign(b[1] - a[1]) * k;
          if (inGrid(c, r)) grid[r][c] = a[1] === b[1] ? '-' : '|';
        }
      }
      w.path.slice(1, -1).forEach((q) => {
        if (inGrid(q[0], q[1])) grid[q[1]][q[0]] = '+';
      });
    });
    wires.forEach((w) => {
      if (!w.path) return;
      [w.path[0], w.path[w.path.length - 1]].forEach((q) => {
        if (inGrid(q[0], q[1])) grid[q[1]][q[0]] = 'w';
      });
    });
    parts.forEach((p) =>
      p.pins.forEach((q) => {
        if (inGrid(q.c, q.r)) grid[q.r][q.c] = SYM[p.type] || '#';
      }),
    );
    map.push(
      '\nTop view (' +
        COLS +
        ' x ' +
        ROWS +
        ' holes). R resistor, C capacitor, L LED, D diode, Q transistor, U IC, Z ZIF, H/h header, S switch, B buzzer, w wire end, -|+ wire',
    );
    map.push(
      '     ' +
        Array.from({ length: COLS }, (_, c) =>
          (c + 1) % 5 === 0
            ? String((c + 1) % 100)
                .padStart(2, ' ')
                .slice(-1)
            : ' ',
        ).join(' '),
    );
    grid.forEach((row, r) => map.push(G.rowL(r).padStart(3) + '  ' + row.join(' ')));
    map.push('\nParts');
    parts.forEach((p) =>
      map.push(
        '  ' +
          String(p.id).padEnd(8) +
          ' ' +
          String(p.type).padEnd(10) +
          'step ' +
          String(stepIdx[p.step]).padEnd(3) +
          p.pins.map((q) => hole(q.c, q.r) + (q.n ? '(' + q.n + ')' : '')).join(' '),
      ),
    );
  }
  const summary = [];
  summary.push('\n' + P.meta.title + (ASBUILT ? '  [as-built: electrical checks skipped]' : ''));
  summary.push(
    '  board ' +
      COLS +
      ' x ' +
      ROWS +
      ' holes, ' +
      (steps.length - 1) +
      ' steps, ' +
      parts.length +
      ' parts, ' +
      wires.length +
      ' flat wires, ' +
      bridges.length +
      ' bridges, ' +
      links.length +
      ' folded leads, ' +
      rails.length +
      ' rails, ' +
      jumpers.length +
      ' jumpers',
  );
  if (wires.length)
    summary.push('  insulated wire to cut: ' + wires.reduce((s, w) => s + CM.cutMM(w.path), 0) + ' mm');
  if (rails.length)
    summary.push(
      '  bare wire for rails: ' +
        Math.round(rails.reduce((s, R) => s + R.paths.reduce((t, p) => t + CM.gridLen(p), 0), 0) * CM.PITCH) +
        ' mm',
    );
  return { errors, warnings, nets, map: map.join('\n'), summary: summary.join('\n') };
}

module.exports = { checkLayout };
