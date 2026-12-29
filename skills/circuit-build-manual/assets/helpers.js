/* circuit-build-manual helpers (global CM).
   Shared by the browser engine and the Node checker, so there is no three.js in here and the only DOM code is the guarded listener at the end.
   Units: one grid unit = one hole pitch (2.54 mm). c = column (x, left to right), r = row (z, top to bottom), both 0-indexed. */
(function (root) {
  'use strict';
  const PITCH = 2.54;

  /* ---------- grid naming ---------- */
  function grid(cols, rows) {
    const rowL = r => { let s = '', n = r + 1; while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
    const hole = (c, r) => rowL(r) + '-' + (c + 1);                      // "F-5": the dash keeps holes apart from pin names like A3 or D13
    const H = (c, r) => '<span class="h">' + hole(c, r) + '</span>';     // hole chip for step text
    return { cols, rows, rowL, hole, H };
  }

  /* ---------- resistor values ---------- */
  const BAND_NAMES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
  const BAND_HEX = ['#111111', '#6b3e1e', '#c1121f', '#f07a13', '#f2c21a', '#1c9a4b', '#1f63d8', '#7b3fb5', '#8a8f96', '#f4f4f0'];
  function ohms(v) { const m = /^\s*([\d.]+)\s*([kKmMrRΩ]?)/.exec(String(v)); if (!m) return null; let x = parseFloat(m[1]); const u = m[2]; if (u === 'k' || u === 'K') x *= 1e3; else if (u === 'M') x *= 1e6; return isFinite(x) ? x : null; }
  function resistor(v) {                                                 // '4.7k' -> { label: '4.7 kΩ', bands: ['yellow','violet','red'], hex: [...] }
    const x = ohms(v); if (!x || x < 1) return { label: String(v), bands: null, hex: null };
    let e = Math.floor(Math.log10(x) + 1e-9) - 1, d = Math.round(x / Math.pow(10, e)); if (d >= 100) { d = Math.round(d / 10); e++; }
    const mult = e >= 0 ? e : null, i1 = Math.floor(d / 10), i2 = d % 10;
    const fmt = n => String(+n.toFixed(2));
    const label = x >= 1e6 ? fmt(x / 1e6) + ' MΩ' : x >= 1e3 ? fmt(x / 1e3) + ' kΩ' : fmt(x) + ' Ω';
    return { label, bands: [BAND_NAMES[i1], BAND_NAMES[i2], mult === null ? 'gold' : BAND_NAMES[mult]], hex: [BAND_HEX[i1], BAND_HEX[i2], mult === null ? '#c9a227' : BAND_HEX[mult]] };
  }

  /* ---------- frames for dual-row parts (DIP sockets, chips, ZIF sockets) ----------
     pin1 = [c, r] of pin 1. dir = which way pins 1..n/2 run: 'right' | 'left' | 'up' | 'down'.
     Seen from the top, numbering goes counter-clockwise, so the second row sits to the left of the travel direction:
       dir 'down'  -> pin 1 top-left,     second row to the right
       dir 'right' -> pin 1 bottom-left,  second row above
       dir 'up'    -> pin 1 bottom-right, second row to the left
       dir 'left'  -> pin 1 top-right,    second row below
     width = row spacing in holes: 3 for 0.3" parts, 6 for 0.6" parts. */
  const DIRS = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] };
  function frame(pin1, dir, n, width) {
    const d = DIRS[dir]; if (!d) throw new Error('dir must be right, left, up or down, got ' + dir);
    const w = width || 3, half = n / 2, off = [d[1] * w, -d[0] * w];
    const pins = [];
    for (let i = 0; i < half; i++) pins.push({ c: pin1[0] + d[0] * i, r: pin1[1] + d[1] * i, num: i + 1 });
    for (let i = 0; i < half; i++) pins.push({ c: pin1[0] + off[0] + d[0] * (half - 1 - i), r: pin1[1] + off[1] + d[1] * (half - 1 - i), num: half + 1 + i });
    const cx = pin1[0] + d[0] * (half - 1) / 2 + off[0] / 2, cz = pin1[1] + d[1] * (half - 1) / 2 + off[1] / 2;
    return { pin1, dir, n, w, d, off, pins, cx, cz, angle: Math.atan2(-d[1], d[0]) };   // angle = rotation about Y that maps local +x onto dir
  }
  // local (x along dir from the centre, z toward the pin-1 row) -> grid coordinates
  function frameToGrid(f, x, z) { return [f.cx + f.d[0] * x - f.d[1] * z, f.cz + f.d[1] * x + f.d[0] * z]; }
  function frameRect(f, x0, x1, z0, z1) { const a = frameToGrid(f, x0, z0), b = frameToGrid(f, x1, z1); return { t: 'r', x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }; }

  /* ---------- part constructors: each returns a plain object the engine and the checker both read ----------
     Every pin carries a net name (n). Pins that share a name must end up connected, pins with different names must not.
     Use a unique name starting with 'nc' for pins that are deliberately left unconnected. */
  const pin = (at, n, name, num) => { const o = { c: at[0], r: at[1], n: n }; if (name !== undefined) o.name = name; if (num !== undefined) o.num = num; return o; };
  const netAt = (nets, i, id) => (nets && nets[i] !== undefined && nets[i] !== null) ? nets[i] : 'nc_' + id + '_' + (i + 1);
  const base = (o, type, pins, extra) => Object.assign({ id: o.id, type, step: o.step, value: o.value, info: o.info, title: o.title, name: o.name, label: o.label, approx: o.approx, pins }, extra || {});

  const P = {
    // axial resistor. value like '220', '4.7k', '1M'. A span of 3+ holes lies flat; 1 or 2 holes stands upright.
    res: o => base(o, 'res', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))], { body: o.body }),
    // axial diode. nets = [anode, cathode]; the band is at the cathode ("to") end.
    diode: o => base(o, 'diode', [pin(o.anode, netAt(o.nets, 0, o.id), 'A'), pin(o.cathode, netAt(o.nets, 1, o.id), 'K')]),
    // Clear 5 mm phototransistor. nets = [collector, emitter]. The flat edge and short lead mark the collector.
    photo: o => base(o, 'photo', [pin(o.collector, netAt(o.nets, 0, o.id), 'C'), pin(o.emitter, netAt(o.nets, 1, o.id), 'E')], { size: o.size || 5 }),
    // ceramic disc capacitor
    cap: o => base(o, 'cap', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))]),
    ldr: o => base(o, 'ldr', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))]),
    ntc: o => base(o, 'ntc', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))], { bodyMM: o.bodyMM || { length: 3.3, width: 3, height: 6 } }),
    // four-lead RGB LED, leads spread one hole apart. nets in lead order: red, cathode, blue, green.
    rgbled: o => { const d = DIRS[o.dir || 'right'], names = o.names || ['red', 'cathode', 'blue', 'green'];
      return base(o, 'rgbled', names.map((name, i) => pin([o.from[0] + d[0] * i, o.from[1] + d[1] * i], netAt(o.nets, i, o.id), name, i + 1)), { bodyMM: o.bodyMM || { length: 5, width: 5, height: 8.6, flange: 5.9 } }); },
    // passive piezo sounder, two holes apart. Either way round.
    piezo: o => base(o, 'piezo', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))], { bodyMM: o.bodyMM || { length: 9, width: 9, height: 8 } }),
    // DIP signal relay on a 16-pin outline. nets in the order of the pins that exist: 1, 4, 6, 8, 9, 11, 13, 16.
    relay: o => { const f = frame(o.pin1, o.dir || 'right', 16, 3), keep = [1, 4, 6, 8, 9, 11, 13, 16];
      return base(o, 'relay', keep.map((num, i) => { const q = f.pins[num - 1]; return pin([q.c, q.r], netAt(o.nets, i, o.id), String(num), num); }), { frame: f, bodyMM: o.bodyMM || { length: 20.5, width: 10.1, height: 11.5 } }); },
    // DIP switch. Switch k joins pin k to the pin facing it. state[k] is true when that switch is on.
    dipsw: o => { const state = o.state || [false, false], f = frame(o.pin1, o.dir || 'right', state.length * 2, 3);
      return base(o, 'dipsw', f.pins.map((q, i) => pin([q.c, q.r], netAt(o.nets, i, o.id), String(q.num), q.num)), { frame: f, state, bodyMM: o.bodyMM || { length: state.length * 2.54 + 2.18, width: 9.78, height: 7.6 } }); },
    // radial electrolytic. dia and height in mm (default 5 x 11).
    ecap: o => base(o, 'ecap', [pin(o.plus, netAt(o.nets, 0, o.id), '+'), pin(o.minus, netAt(o.nets, 1, o.id), '−')], { dia: o.dia || 5, height: o.height || 11 }),
    // LED. color = 'red' | 'green' | 'yellow' | 'blue' | 'white' or a hex. size 3 or 5 (mm). nets = [anode, cathode].
    led: o => base(o, 'led', [pin(o.anode, netAt(o.nets, 0, o.id), 'A'), pin(o.cathode, netAt(o.nets, 1, o.id), 'K')], { color: o.color || 'red', size: o.size || 5 }),
    // TO-92 transistor. Give the three holes in datasheet order (pin 1, 2, 3 as read facing the flat side).
    // The flat face then points to the right-hand side of the direction pin 1 -> pin 3 (toward the viewer when they run left to right).
    to92: o => base(o, 'to92', o.pins.map((q, i) => pin(q, netAt(o.nets, i, o.id), o.names ? o.names[i] : String(i + 1), i + 1))),
    // TO-220 regulator or power transistor, standing. Pins in datasheet order facing the printed side.
    to220: o => base(o, 'to220', o.pins.map((q, i) => pin(q, netAt(o.nets, i, o.id), o.names ? o.names[i] : String(i + 1), i + 1))),
    // 12 mm buzzer, pins 3 holes apart
    buzzer: o => base(o, 'buzzer', [pin(o.plus, netAt(o.nets, 0, o.id), '+'), pin(o.minus, netAt(o.nets, 1, o.id), '−')], { dia: o.dia || 12 }),
    // 6 x 6 mm tact switch. at = its top-left hole. It covers 4 x 3 holes; the two pins on each row are joined inside the switch.
    // nets = [row-1 net, row-2 net]. vertical: true turns it a quarter turn (3 x 4 holes, pins joined along each column).
    tact: o => { const [c, r] = o.at, v = !!o.vertical, a = netAt(o.nets, 0, o.id), b = netAt(o.nets, 1, o.id);
      const pins = v ? [pin([c, r], a), pin([c, r + 3], a), pin([c + 2, r], b), pin([c + 2, r + 3], b)] : [pin([c, r], a), pin([c + 3, r], a), pin([c, r + 2], b), pin([c + 3, r + 2], b)];
      return base(o, 'tact', pins, { internal: [[0, 1], [2, 3]], cap: o.cap }); },
    // single-row pin header. kind 'female' (socket strip) or 'male'. from = first hole, n pins running 'right' or 'down'.
    // nets[i] and names[i] per pin. to[i] is an optional note of what plugs in there (shown when the part is tapped).
    header: o => { const d = DIRS[o.dir || 'right'], pins = []; for (let i = 0; i < o.n; i++) { const q = pin([o.from[0] + d[0] * i, o.from[1] + d[1] * i], netAt(o.nets, i, o.id), o.names ? o.names[i] : undefined, i + 1); if (o.to && o.to[i]) q.to = o.to[i]; pins.push(q); }
      return base(o, o.kind === 'male' ? 'mhdr' : 'fhdr', pins); },
    // DIP IC socket or a chip soldered straight to the board. nets: array of n net names in pin order, or an object { pinNumber: net }.
    // chip: 'label' draws a chip seated in it from the same step. For a chip added in a later step use P.chip({ into }).
    dip: o => { const f = frame(o.pin1, o.dir || 'down', o.n, o.wide ? 6 : 3), nets = o.nets || {};
      const pins = f.pins.map(q => pin([q.c, q.r], Array.isArray(nets) ? netAt(nets, q.num - 1, o.id) : (nets[q.num] !== undefined ? nets[q.num] : 'nc_' + o.id + '_' + q.num), o.names ? o.names[q.num - 1] : 'pin ' + q.num, q.num));
      return base(o, 'dip', pins, { frame: f, socket: o.socket !== false, chip: o.chip }); },
    // ZIF test socket. Same pin1 / dir rules as dip; the lever is at the pin-1 end.
    zif: o => { const f = frame(o.pin1, o.dir || 'right', o.n, o.wide ? 6 : 3), nets = o.nets || {};
      const pins = f.pins.map(q => pin([q.c, q.r], Array.isArray(nets) ? netAt(nets, q.num - 1, o.id) : (nets[q.num] !== undefined ? nets[q.num] : 'nc_' + o.id + '_' + q.num), 'socket ' + q.num, q.num));
      return base(o, 'zif', pins, { frame: f }); },
    // a chip pushed into an existing socket (dip or zif) in a later step. n pins (default: the socket's size), shifted `offset` positions along the socket from its pin-1 end.
    chip: o => base(o, 'chip', [], { into: o.into, n: o.n, offset: o.offset || 0, chipLabel: o.chipLabel || o.value || o.id }),
    // 3296-style trimmer potentiometer, three pins in a line one hole apart
    trimpot: o => base(o, 'trimpot', o.pins.map((q, i) => pin(q, netAt(o.nets, i, o.id), ['1', 'wiper', '3'][i], i + 1))),
    // screw terminal block, 5.08 mm pitch: pins two holes apart. from = first hole, n ways.
    terminal: o => { const d = DIRS[o.dir || 'right'], spacing = o.spacing || 2, pins = []; for (let i = 0; i < o.n; i++) pins.push(pin([o.from[0] + d[0] * spacing * i, o.from[1] + d[1] * spacing * i], netAt(o.nets, i, o.id), o.names ? o.names[i] : undefined, i + 1)); return base(o, 'terminal', pins); },
    // small SPDT slide switch, three pins one hole apart
    slide: o => base(o, 'slide', o.pins.map((q, i) => pin(q, netAt(o.nets, i, o.id), ['1', 'common', '3'][i], i + 1))),
    // HC-49S crystal, pins two holes apart
    crystal: o => base(o, 'crystal', [pin(o.from, netAt(o.nets, 0, o.id)), pin(o.to, netAt(o.nets, 1, o.id))]),
    // a part type you define yourself in project.customParts[type]. pins: [{ at: [c, r], net, name }]
    custom: o => base(o, o.type, o.pins.map((q, i) => pin(q.at, q.net !== undefined ? q.net : 'nc_' + o.id + '_' + (i + 1), q.name, i + 1)), { opts: o.opts || {}, internal: o.internal }),
    // insulated wire lying flat on the top side. path = list of holes, each leg horizontal or vertical. Both ends go through holes.
    wire: o => ({ id: o.id, step: o.step, net: o.net, color: o.color || '#1f63d8', path: o.path, info: o.info || '' })
  };

  /* ---------- footprints: the area a part covers on the top side, in grid units ---------- */
  const rect = (x0, x1, y0, y1) => ({ t: 'r', x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) });
  function alongRect(p, halfLen, halfWid) {      // rectangle centred on the pins, long axis along the first->last pin
    const a = p.pins[0], b = p.pins[p.pins.length - 1], cx = (a.c + b.c) / 2, cy = (a.r + b.r) / 2;
    return a.r === b.r ? rect(cx - halfLen, cx + halfLen, cy - halfWid, cy + halfWid) : rect(cx - halfWid, cx + halfWid, cy - halfLen, cy + halfLen);
  }
  const span = p => { const a = p.pins[0], b = p.pins[p.pins.length - 1]; return Math.abs(a.c - b.c) + Math.abs(a.r - b.r); };
  const pinsBox = (p, m) => { const xs = p.pins.map(q => q.c), ys = p.pins.map(q => q.r); return rect(Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m); };
  function footprint(p, custom) {
    const xs = p.pins.map(q => q.c), ys = p.pins.map(q => q.r);
    const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
    const circ = r => ({ t: 'c', cx, cy, r });
    if (p.bodyMM) {
      const hl = p.bodyMM.length / (2 * PITCH), hw = p.bodyMM.width / (2 * PITCH);
      if (p.type === 'nano') {
        const { x, c, r } = p.mount, a = x ? hl : hw, b = x ? hw : hl;
        return rect(c - a, c + a, r - b, r + b);
      }
      if (['res', 'diode', 'cap', 'ntc', 'terminal', 'to92', 'trimpot'].includes(p.type)) return alongRect(p, hl, hw);
      if (p.type === 'tact') return p.pins[0].r === p.pins[1].r
        ? rect(cx - hl, cx + hl, cy - hw, cy + hw) : rect(cx - hw, cx + hw, cy - hl, cy + hl);
      if (['dip', 'relay', 'dipsw'].includes(p.type)) return frameRect(p.frame, -hl, hl, -hw, hw);
      if (['led', 'photo', 'rgbled'].includes(p.type)) return circ(p.bodyMM.flange / (2 * PITCH));
      if (['ldr', 'piezo'].includes(p.type)) return circ(p.bodyMM.width / (2 * PITCH));
    }
    switch (p.type) {
      case 'res': case 'diode': return span(p) >= 3 ? alongRect(p, 1.3, .45) : { t: 'c', cx: p.pins[0].c, cy: p.pins[0].r, r: .48 };
      case 'cap': return alongRect(p, Math.max(1, span(p) / 2 + .2), .42);
      case 'ecap': return circ(p.dia / 2 / PITCH);
      case 'led': case 'photo': return circ(p.size / 2 / PITCH + .16);
      case 'to92': return alongRect(p, .92, .7);
      case 'to220': return alongRect(p, 2.0, .9);
      case 'buzzer': return circ(p.dia / 2 / PITCH);
      case 'tact': return rect(cx - 1.2, cx + 1.2, cy - 1.2, cy + 1.2);
      case 'fhdr': case 'mhdr': return pinsBox(p, .5);
      case 'dip': return frameRect(p.frame, -(p.frame.n / 4 - .5) - .7, (p.frame.n / 4 - .5) + .7, -(p.frame.w / 2 + .5), p.frame.w / 2 + .5);
      case 'zif': { const h = p.frame.n / 4 - .5, hw = p.frame.w / 2 + 1.45; return frameRect(p.frame, -h - 4.0, h + .8, -hw, hw); }
      case 'trimpot': return alongRect(p, 1.9, .95);
      case 'terminal': return alongRect(p, span(p) / 2 + 1, 1.5);
      case 'slide': return alongRect(p, 1.7, .87);
      case 'crystal': return alongRect(p, 2.2, .93);
      case 'chip': return null;
      default: { const cp = custom && custom[p.type]; if (cp && cp.footprint) return cp.footprint(p, { rect, alongRect, pinsBox, PITCH }); return p.pins.length ? pinsBox(p, .5) : null; }
    }
  }

  const gridLen = path => path.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - path[i][0]) + Math.abs(q[1] - path[i][1]), 0);
  const cutMM = path => Math.round(gridLen(path) * PITCH + 8);       // cut length of a flat wire: its run plus 4 mm of bare copper at each end

  // One stock allowance per rail, shared across all of its branches.
  function railLengths(paths) {
    const lengthMM = Math.round(paths.reduce((sum, path) => sum + gridLen(path), 0) * PITCH);
    const trimMM = 10;
    return { lengthMM, trimMM, cutMM: lengthMM + trimMM };
  }
  // Manual fallback for starter boards with different drill counts and layouts.
  // Render the checked hole coordinates, never assumed package outlines.
  function placementDiagram(project, step, flipped) {
    const {rows,cols}=project.board;
    const {rowL}=grid(cols,rows);
    const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const paint=value=>/^#[a-f0-9]{3,8}$/i.test(value)?value:'#596976';
    const x=c=>42+c*27, y=r=>42+(flipped? rows-1-r:r)*27;
    const visible=id=>step===0 || (typeof id==='number'? id<=step : id && project.steps.slice(0,step+1).some(s=>s.id===id));
    const mark=(c,r,fill,stroke,size)=>'<circle cx="'+x(c)+'" cy="'+y(r)+'" r="'+size+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2"/>';
    const text=(x,y,value,fill='#122c37')=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+fill+'">'+escape(value)+'</text>';
    const path=(points,color,width)=>'<polyline fill="none" stroke="'+paint(color)+'" stroke-width="'+width+'" stroke-linejoin="round" stroke-linecap="round" points="'+points.map(([c,r])=>x(c)+','+y(r)).join(' ')+'"/>';
    const width=cols*27+58, height=rows*27+84;
    const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" font-family="monospace" font-size="13">',
      '<rect width="100%" height="100%" rx="12" fill="#e9edf0"/><defs><pattern id="holes" x="28.5" y="28.5" width="27" height="27" patternUnits="userSpaceOnUse"><circle cx="13.5" cy="13.5" r="4" fill="#2a424d" stroke="#c1aa79" stroke-width="2"/></pattern></defs>',
      '<rect x="28.5" y="28.5" width="'+cols*27+'" height="'+rows*27+'" fill="url(#holes)" stroke="#63838b"/>'];
    for(let c=0;c<cols;c++)svg.push(text(x(c),18,c+1));
    for(let r=0;r<rows;r++)svg.push(text(14,y(r)+4,rowL(r)));
    if(flipped) {
      for(const rail of (project.rails||[]).filter(r=>visible(r.step))) for (const points of rail.paths) svg.push(path(points,rail.color||'#a35730',4));
      if(visible(project.solder?.bridges))for(const bridge of project.bridges||[])svg.push(path([bridge.a,bridge.b],'#616d84',6));
      if(visible(project.solder?.folds))for(const link of project.links||[])svg.push(path(link.path,'#927242',5));
    } else {
      for(const wire of (project.wires||[]).filter(w=>visible(w.step)))svg.push(path(wire.path,wire.color||'#9c3f38',4));
    }
    for(const part of (project.parts||[]).filter(p=>visible(p.step))) {
      const pins=part.pins?.length ? part.pins : project.parts.find(q=>q.id===part.into)?.pins;
      if(!pins?.length)continue;
      const active=step>0 && (project.steps[step].id===part.step || step===part.step);
      const fill=active?'#feca16':flipped?'#708c96':'#166c62';
      if(!flipped && pins.length===2)svg.push(path(pins.map(p=>[p.c,p.r]),fill,4));
      for(const [i,p] of pins.entries()) {
        svg.push(mark(p.c,p.r,fill,active?'#713d0b':'#365465',i===0&&!flipped?11:6));
        if(!flipped && i===0)svg.push('<g font-size="'+(part.id.length>3?7:10)+'" font-weight="bold">'+text(x(p.c),y(p.r)+3,part.id,active?'#1b2936':'#fff')+'</g>');
      }
    }
    svg.push(text(width/2,height-34,(flipped?'Solder side · row A at bottom':'Component side · row A at top')+' · '+(step?'Step '+step:'Overview')),
      text(width/2,height-13,'Hole map only · See instructions for off-board connections.'),'</svg>');
    return svg.join('');
  }

  const CM = { placementDiagram, PITCH, grid, ohms, resistor, frame, frameToGrid, frameRect, DIRS, P, footprint, gridLen, cutMM, railLengths };
  if (typeof module !== 'undefined' && module.exports) module.exports = CM;
  root.CM = CM;
})(typeof window !== 'undefined' ? window : globalThis);

// Turning the board moves every row, so aim the camera at the step's parts again.
if (typeof document !== 'undefined') {
  let side;
  const solder = () => document.getElementById('vFlip')?.getAttribute('aria-pressed');
  document.addEventListener('click', () => { side = solder(); }, true);
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('#vTop, #vFlip') && side !== solder()) document.getElementById('vFit').click();
  });
}
