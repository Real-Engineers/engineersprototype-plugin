/* circuit-build-manual engine.
   Turns a project (buildProject(), see references/project-format.md) into the interactive 3D step-by-step manual.
   Needs: three.js r128 + examples/js/controls/OrbitControls.js, helpers.js (global CM) and the page shell (assets/shell.html).
   Coordinates: board space uses grid units, x = column, z = row, y = up. Hole (c, r) sits at (c, 0, r); the board's top face is y = 0. */
(function () {
'use strict';
// Single-part viewers share the rendering policy and picking gestures with
// assembly guides. They use millimetres and an orthographic camera, with no
// synthetic board or assembly steps.
function createViewport(canvas) {
  const query = new URLSearchParams(location.search);
  const options = window.CBM_OPTIONS || {};
  let renderer;
  try { if (query.has("nowebgl")) throw new Error("Illustrated mode"); renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { renderer = null; }
  const has3d = !!renderer;
  if (!has3d) return null;
  const qualityPreference = options.quality || query.get('quality');
  const gpuInfo = has3d && renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const softwareGPU = gpuInfo && /swiftshader|llvmpipe|software/i.test(renderer.getContext().getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL));
  let lowQuality = qualityPreference === 'low' || (has3d && qualityPreference !== 'high' &&
    (softwareGPU || renderer.capabilities.maxTextureSize < 4096 || (!renderer.capabilities.isWebGL2 && !renderer.extensions.has('OES_texture_float')) || (innerWidth <= 600 && devicePixelRatio >= 2)));
  let qualityFrames = 0, qualitySlowFrames = 0, qualityLastFrame = 0;
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .78; renderer.shadowMap.enabled = !lowQuality; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0x000000, 0);
  function sample(now, need) {
    if (!lowQuality && qualityPreference !== 'high' && qualityFrames < 45 && need) {
      if (qualityLastFrame && now - qualityLastFrame < 250) { qualityFrames++; if (now - qualityLastFrame > 32) qualitySlowFrames++; }
      qualityLastFrame = now;
      if (qualityFrames >= 30 && qualitySlowFrames > qualityFrames * .6) { lowQuality = true; renderer.shadowMap.enabled = false; return true; }
    } else qualityLastFrame = 0;
    return false;
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lowQuality ? 1 : 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  return { renderer, get lowQuality() { return lowQuality; }, sample, resize };
}

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
function studioEnvironment(renderer, scene) {
  const studio = tex(512, 256, (g, w, h) => {
    const light = g.createLinearGradient(0, 0, 0, h); light.addColorStop(0, '#dfe9f3'); light.addColorStop(.5, '#718293'); light.addColorStop(1, '#26313b'); g.fillStyle = light; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.fillRect(80, 35, 100, 90); g.fillStyle = '#c2d5e8'; g.fillRect(330, 50, 65, 100);
  });
  studio.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer); const environment = pmrem.fromEquirectangular(studio); scene.environment = environment.texture; studio.dispose(); pmrem.dispose();
  return environment;
}

function onPick(canvas, signal, pick) {
  let down = null;
  const pointers = new Set();
  canvas.addEventListener('pointerdown', e => {
    pointers.add(e.pointerId);
    down = pointers.size === 1 && e.button === 0 ? { x:e.clientX, y:e.clientY, t:performance.now(), id:e.pointerId } : null;
  }, {signal});
  canvas.addEventListener('pointermove', e => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 7) down = null;
  }, {signal});
  canvas.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); down = null; }, {signal});
  canvas.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId);
    if (down && down.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 450) pick(e);
    down = null;
  }, {signal});

}

// Perfboard projects use the standalone page shell. Solderless adapters supply
// geometry and panel bindings, and share the same renderer and step lifecycle.
function mount(adapter) {
const PRJ = adapter ? adapter.project : buildProject();
const events = new AbortController();
const {signal} = events;
let frameId, resizeObserver, board, ready = false;
const options = window.CBM_OPTIONS || {}, query = new URLSearchParams(location.search);
const theme = query.get('theme');
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
const COLS = PRJ.board.cols, ROWS = PRJ.board.rows, G = CM.grid(COLS, ROWS), hole = G.hole, MM = CM.PITCH;
const ASBUILT = PRJ.mode === 'asbuilt';
const $ = s => (adapter?.root || document).querySelector(s);
if (ASBUILT) {
  document.body.classList.add('estimated');
  $('.brand').innerHTML = 'Estimated from photos<span>' + COLS + ' × ' + ROWS + ' holes · ' + (PRJ.steps.length - 1) + ' views</span>';
  $('#strip').setAttribute('aria-label', 'Board views');
  $('#prev').setAttribute('aria-label', 'Previous view');
}
const BW = (PRJ.board.widthMM || (COLS - 1) * MM + 8) / MM, BH = (PRJ.board.heightMM || (ROWS - 1) * MM + 8) / MM, TH = 0.63, CX = (COLS - 1) / 2, CZ = (ROWS - 1) / 2;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let reduce = motionPreference.matches;
motionPreference.addEventListener('change', () => { reduce = motionPreference.matches; if (has3d) settle(); }, {signal});
let visible = true;
if (!adapter) window.addEventListener('message', event => {
  if (event.origin === location.origin && event.source === parent && event.data?.type === 'visibility') visible = event.data.visible;
  if (event.origin === location.origin && event.source === parent && event.data?.type === 'theme' && ['light', 'dark'].includes(event.data.theme)) document.documentElement.dataset.theme = event.data.theme;
});
const steps = PRJ.steps, stepIdx = {}; steps.forEach((s, i) => { stepIdx[s.id] = i; });
const SI = id => { if (typeof id === 'number') return id; if (!(id in stepIdx)) { console.error('Unknown step id "' + id + '"'); return steps.length - 1; } return stepIdx[id]; };
const PHASES = Object.assign({ cover: 'Overview', place: 'Place parts', solder: 'Solder', finish: 'Finish' }, PRJ.phases || {});
const WORD = ASBUILT ? 'view' : 'step';
const parts = PRJ.parts || [], wires = PRJ.wires || [], bridges = PRJ.bridges || [], links = PRJ.links || [], rails = PRJ.rails || [], under = PRJ.under || [], extras = PRJ.extras || [], jumpers = PRJ.jumpers || [];
const SOLDER = PRJ.solder || {}, CUSTOM = PRJ.customParts || {};
const partById = {}; parts.forEach(p => { partById[p.id] = p; });

/* ================= three.js basics ================= */
const canvas = adapter ? adapter.canvas : $('#gl'), stage = adapter ? canvas.parentElement : $('#stage');
const viewport = createViewport(canvas);
const renderer = viewport?.renderer, has3d = !!renderer;
if (adapter && !has3d) { events.abort(); return; }
let lowQuality = viewport?.lowQuality;
const col = h => new THREE.Color(h).convertSRGBToLinear();
const std = (h, o = {}) => {
  if (!lowQuality) return new THREE.MeshStandardMaterial(Object.assign({ color: col(h), roughness: .6, metalness: 0, envMapIntensity: .5 }, o));
  const basic = { color: col(h), shininess: o.metalness ? 45 : 12, specular: col(o.metalness ? '#8a9098' : '#252525') };
  for (const key of ['map', 'transparent', 'opacity', 'depthWrite', 'side', 'emissive', 'emissiveIntensity']) if (key in o) basic[key] = o[key];
  return new THREE.MeshPhongMaterial(basic);
};
const phong = (h, sp, sh, o) => new THREE.MeshPhongMaterial(Object.assign({ color: col(h), specular: col(sp), shininess: sh }, o || {}));
const M = {};
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2000);
const pivot = new THREE.Group(), boardG = new THREE.Group(), extraG = new THREE.Group();
pivot.position.set(CX, -TH / 2, CZ); boardG.position.set(-CX, TH / 2, -CZ); pivot.add(boardG); scene.add(pivot, extraG);
let controls = null, need = true;
const els = [];           // everything that appears at some step: parts, wires, solder work, off-board modules, jumpers
const anims = [];
const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* B: collect primitive shapes per material, then merge them into one mesh per material (keeps draw calls low). */
function merged(list) {
  let n = 0; const gs = list.map(o => { const g = o.g.index ? o.g.toNonIndexed() : o.g; if (o.m) g.applyMatrix4(o.m); n += g.attributes.position.count; return g; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let k = 0;
  gs.forEach(g => { pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, k * 2); k += g.attributes.position.count; });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
class B {
  constructor() { this.map = new Map(); }
  add(g, mat, m) { if (!this.map.has(mat)) this.map.set(mat, []); this.map.get(mat).push({ g, m }); return this; }
  box(mat, w, h, d, x, y, z, ry) { const m = new THREE.Matrix4().makeRotationY(ry || 0); m.setPosition(x, y, z); return this.add(new THREE.BoxGeometry(w, h, d), mat, m); }
  bevel(mat, w, h, d, x, y, z, edge = .08) {
    const sh = new THREE.Shape(), a = w / 2 - edge, c = d / 2 - edge;
    sh.moveTo(-a, -c); sh.lineTo(a, -c); sh.lineTo(a, c); sh.lineTo(-a, c); sh.closePath();
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2); m.setPosition(x, y - h / 2 + edge, z);
    return this.add(new THREE.ExtrudeGeometry(sh, { depth: h - 2 * edge, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelSegments: 1 }), mat, m);
  }
  cyl(mat, r, h, x, y, z, seg, rTop, open) { return this.add(new THREE.CylinderGeometry(rTop === undefined ? r : rTop, r, h, seg || 16, 1, !!open), mat, new THREE.Matrix4().makeTranslation(x, y, z)); }
  sph(mat, r, x, y, z, sx, sy, sz) { const m = new THREE.Matrix4().makeScale(sx || 1, sy || 1, sz || 1); m.setPosition(x, y, z); return this.add(new THREE.SphereGeometry(r, 14, 10), mat, m); }
  rod(mat, a, b, r, seg, geo) { const d = new THREE.Vector3().subVectors(b, a), len = d.length(); if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(.5), q, new THREE.Vector3(1, 1, 1));
    return this.add(geo || new THREE.CylinderGeometry(r, r, len, seg || 8, 1), mat, m); }
  tube(mat, pts, r) { return this.add(new THREE.TubeGeometry(curveOf(pts), Math.max(8, pts.length * 6), r, 8, false), mat); }
  group() { const g = new THREE.Group(); this.map.forEach((list, mat) => { const mesh = new THREE.Mesh(merged(list), mat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }); return g; }
}
const stub = (b, x, z) => b.cyl(M.silver, .1, 1.14, x, -.55, z, 6);     // the bit of lead that pokes out under the board
// put a group built around the origin (long axis = local x) onto two holes
function placeX(g, p0, p1) { g.position.set((p0.c + p1.c) / 2, 0, (p0.r + p1.r) / 2); g.rotation.y = Math.atan2(-(p1.r - p0.r), p1.c - p0.c); return g; }
function placeFrame(g, f) { g.position.set(f.cx, 0, f.cz); g.rotation.y = f.angle; return g; }

/* ================= materials + textures ================= */
const BOARD_STYLES = {
  phenolic: { top: '#a06c3c', bot: '#94602f', edge: '#7c4f26', grain: true, ring: 'copper', label: 'rgba(255,236,205,.9)', hole: '#1b0e06' },
  green: { top: '#16804a', bot: '#157646', edge: '#0f5c33', grain: false, ring: 'tin', label: 'rgba(235,245,238,.9)', hole: '#0c2a18' },
  blue: { top: '#1f4fa3', bot: '#1c4792', edge: '#163a78', grain: false, ring: 'tin', label: 'rgba(235,240,250,.9)', hole: '#0a1730' }
};
const STYLE = Object.assign({}, BOARD_STYLES[PRJ.board.style] || BOARD_STYLES.phenolic, PRJ.board.colors || {});
const LED_HEX = { red: '#e5291c', green: '#27c24c', yellow: '#f2c21a', orange: '#f07a13', blue: '#2a6cf0', white: '#f1f1ee' };
function makeMaterials() {
  M.environment = studioEnvironment(renderer, scene);
  M.silver = std('#dce2e8', { roughness: .2, metalness: .85 });
  M.solder = std('#c4ccd3', { roughness: .19, metalness: .88 });
  M.gold = std('#d1a038', { roughness: .24, metalness: .65 });
  M.brass = phong('#a88b3d', '#ffe9a0', 50);
  M.black = std('#17181b', { roughness: .5 });
  M.dark = std('#050506', { roughness: .9 });
  const mold = tex(128, 128, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    let seed = 37;
    for (let i = 0; i < 7000; i++) { seed = (seed * 16807) % 2147483647; const v = 90 + seed % 80; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(seed % w, Math.floor(seed / w) % h, 1, 1); }
  });
  mold.encoding = THREE.LinearEncoding; mold.wrapS = mold.wrapT = THREE.RepeatWrapping;
  M.ic = std('#25272b', { roughness: .78, bumpMap: mold, bumpScale: .025 });
  M.black.bumpMap = mold; M.black.bumpScale = .018;
  M.zif = std('#149a52', { roughness: .45 });
  M.zifD = std('#0c7a3e', { roughness: .5 });
  M.white = std('#f1f1ee', { roughness: .7 });
  M.cer = std('#c77d2a', { roughness: .55 });
  M.alu = std('#b9bec6', { roughness: .33, metalness: .65 });
  M.pcbUno = std('#0b7f86', { roughness: .5 });
  M.pcbLcd = std('#0f6b3c', { roughness: .5 });
  M.lcdFrame = std('#1a1b1e', { roughness: .35, metalness: .3 });
  M.blue = std('#2a58c9', { roughness: .4 });
  M.red = std('#b3261e', { roughness: .5 });
  M.green = std('#1c9a4b', { roughness: .5 });
  M.edge = std(STYLE.edge, { roughness: .8 });
  M.ecap = std('#ffffff', { roughness: .45, map: tex(256, 32, (g, w, h) => { g.fillStyle = '#18213f'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfd4dc'; g.fillRect(w * .16, 0, w * .18, h); g.fillStyle = '#18213f'; for (let i = 0; i < 3; i++) g.fillRect(w * .22, 5 + i * 9, w * .06, 3); }) });
  M.diode = {};
  M.diodeEnd = { glass: std('#c46a1a', { roughness: .45 }), epoxy: std('#1a1a1d', { roughness: .5 }) };
  // Clear epoxy. Drawn after the parts inside it, like the LED lens.
  M.clear = lowQuality ? phong('#6d9cb6', '#ffffff', 90) : new THREE.MeshPhysicalMaterial({ color: col('#6d9cb6'), roughness: .12, metalness: 0, clearcoat: 1, clearcoatRoughness: .08 });
  Object.assign(M.clear, { transparent: true, opacity: .58, depthWrite: false });
  M.die = std('#30343c', { roughness: .3 });
  M.wire = {}; M.res = {}; M.resEnd = {};
}
const wireMat = c => M.wire[c] || (M.wire[c] = std(c, { roughness: .42 }));
function resMat(p) {      // band texture from the value, cached per value + body
  const key = p.value + '|' + (p.body || 'tan'); if (M.res[key]) return M.res[key];
  const info = CM.resistor(p.value), body = p.body === 'blue' ? '#3f86c9' : '#d6b683', bands = info.hex || ['#2b2b2b', '#2b2b2b', '#2b2b2b'];
  M.resEnd[key] = std(body, { roughness: .55 });
  return (M.res[key] = std('#ffffff', { roughness: .55, map: tex(4, 128, (g, w, h) => { g.fillStyle = body; g.fillRect(0, 0, w, h);
    (info.hex ? [[.17, bands[0]], [.31, bands[1]], [.45, bands[2]], [.80, '#c9a227']] : []).forEach(([v, c]) => { g.fillStyle = c; g.fillRect(0, h * v - 6, w, 12); }); }) }));
}

function boardTextures() {
  const s = 2048 / BW, W = 2048, Hh = Math.round(BH * s), x0 = CX - BW / 2, z0 = CZ - BH / 2, mx = (BW - (COLS - 1)) / 2, mz = (BH - (ROWS - 1)) / 2;
  const px = c => (c - x0) * s, pyT = r => (r - z0) * s, pyB = r => Hh - (r - z0) * s;
  const showLabels = PRJ.board.labels !== undefined ? PRJ.board.labels : !ASBUILT;
  const base = (g, c1) => { g.fillStyle = c1; g.fillRect(0, 0, W, Hh);
    if (!STYLE.grain) { g.fillStyle = 'rgba(220,240,230,.035)'; for (let i = 0; i < Math.max(W, Hh); i += 8) { g.fillRect(i, 0, 1, Hh); g.fillRect(0, i, W, 1); } }
    if (STYLE.grain) for (let i = 0; i < 2600; i++) { g.fillStyle = 'rgba(' + (i % 2 ? '255,220,170' : '60,25,5') + ',' + (.02 + Math.random() * .04) + ')'; const w = 6 + Math.random() * 60; g.fillRect(Math.random() * W, Math.random() * Hh, w, 1 + Math.random() * 2); }
    const gr = g.createLinearGradient(0, 0, W, Hh); gr.addColorStop(0, 'rgba(255,240,210,.08)'); gr.addColorStop(1, 'rgba(20,15,0,.10)'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh); };
  const labels = (g, py) => { if (!showLabels) return; g.fillStyle = STYLE.label; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (mz >= .9) { g.font = '600 ' + Math.round(s * Math.min(.46, mz * .38)) + 'px system-ui, Arial, sans-serif'; for (let c = 0; c < COLS; c++) { g.fillText(c + 1, px(c), py(-(mz + .35) / 2)); g.fillText(c + 1, px(c), py(ROWS - 1 + (mz + .35) / 2)); } }
    if (mx >= .9) { g.font = '600 ' + Math.round(s * Math.min(.46, mx * .38)) + 'px system-ui, Arial, sans-serif'; for (let r = 0; r < ROWS; r++) { g.fillText(G.rowL(r), px(-(mx + .35) / 2), py(r)); g.fillText(G.rowL(r), px(COLS - 1 + (mx + .35) / 2), py(r)); } } };
  const mounts = (g, py) => { if (PRJ.board.mountHoles === false) return; const ix = Math.min(.7, mx * .45), iz = Math.min(.55, mz * .45);
    [[x0 + ix, z0 + iz], [x0 + BW - ix, z0 + iz], [x0 + ix, z0 + BH - iz], [x0 + BW - ix, z0 + BH - iz]].forEach(([x, z]) => { g.fillStyle = STYLE.hole; g.beginPath(); g.arc(px(x), py(z), s * .35, 0, 7); g.fill(); }); };
  const holes = (g, py, bottom) => { for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (STYLE.ring === 'tin') { g.fillStyle = '#d9dcd4'; g.beginPath(); g.arc(px(c), py(r), s * .37, 0, 7); g.fill(); }
    else if (bottom) { g.fillStyle = '#d98a45'; g.beginPath(); g.arc(px(c), py(r), s * .38, 0, 7); g.fill(); g.fillStyle = '#f0b06a'; g.beginPath(); g.arc(px(c) - s * .06, py(r) - s * .06, s * .26, 0, 7); g.fill(); }
    else { g.fillStyle = 'rgba(255,225,180,.22)'; g.beginPath(); g.arc(px(c), py(r), s * .27, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(245,222,182,.5)'; g.lineWidth = s * .035; g.beginPath(); g.arc(px(c), py(r), s * .21, 0, 7); g.stroke();
    g.save(); if (!lowQuality) g.globalCompositeOperation = 'destination-out';
    g.fillStyle = STYLE.hole; g.beginPath(); g.arc(px(c), py(r), s * .19, 0, 7); g.fill(); g.restore(); } };
  const top = tex(W, Hh, g => { base(g, STYLE.top);
    if (PRJ.board.railGuides !== false && !ASBUILT) { g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = s * .3;      // pencil guides for the rails that run underneath
      rails.forEach(R => { g.strokeStyle = R.color + 'dd'; R.paths.forEach(p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(px(q[0]), pyT(q[1])) : g.moveTo(px(q[0]), pyT(q[1]))); g.stroke(); }); }); }
    holes(g, pyT, false); labels(g, pyT); mounts(g, pyT); });
  const bot = tex(W, Hh, g => { base(g, STYLE.bot); holes(g, pyB, true); labels(g, pyB); mounts(g, pyB); });
  return { top, bot };
}

/* ================= part builders ================= */
function leadSpan(p) { const a = p.pins[0], c = p.pins[p.pins.length - 1]; return Math.abs(a.c - c.c) + Math.abs(a.r - c.r); }
function axialGeometry(len, rad) {
  const geometry = new THREE.LatheGeometry([[-.5, .72], [-.46, 1], [-.35, 1], [-.25, .77], [.25, .77], [.35, 1], [.46, 1], [.5, .72]].map(([y, r]) => new THREE.Vector2(rad * r, len * y)), 20);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / len + .5);
  return geometry;
}
function axial(p, bodyMat, endMat, len, rad) { const a = p.pins[0], c = p.pins[1], b = new B();
  if (leadSpan(p) >= 3) { const y = rad + .1, A = V(a.c, y, a.r), C = V(c.c, y, c.r), d = C.clone().sub(A).normalize(), mid = A.clone().add(C).multiplyScalar(.5);
    const e1 = mid.clone().addScaledVector(d, -len / 2), e2 = mid.clone().addScaledVector(d, len / 2);
    b.rod(bodyMat, e1, e2, rad, 14, axialGeometry(len, rad));
    b.sph(endMat, rad * .72, e1.x, e1.y, e1.z); b.sph(endMat, rad * .72, e2.x, e2.y, e2.z);
    b.tube(M.silver, [V(a.c, -1.1, a.r), A, e1], .1); b.tube(M.silver, [V(c.c, -1.1, c.r), C, e2], .1);
  } else {            // too short to lie flat: stand it on the first hole and loop the other lead over
    const y0 = .35, e1 = V(a.c, y0, a.r), e2 = V(a.c, y0 + len, a.r);
    b.rod(bodyMat, e1, e2, rad, 14, axialGeometry(len, rad));
    b.sph(endMat, rad * .72, e1.x, e1.y, e1.z); b.sph(endMat, rad * .72, e2.x, e2.y, e2.z);
    b.tube(M.silver, [V(a.c, -1.1, a.r), e1], .1); b.tube(M.silver, [e2, V(a.c, y0 + len + .55, a.r), V(c.c, y0 + len + .55, c.r), V(c.c, -1.1, c.r)], .1); }
  return b.group(); }
function bRes(p) { const m = resMat(p), d = p.bodyMM;
  return axial(p, m, M.resEnd[p.value + '|' + (p.body || 'tan')], d ? (d.length - d.width) / MM : 2.3, d ? d.width / (2 * MM) : .42); }
function diodeMat(p) {
  const glass = /DO-35/i.test(p.package || ''), key = glass ? 'glass' : 'epoxy';
  if (!M.diode[key]) M.diode[key] = std('#ffffff', { roughness: .5, map: tex(4, 128, (g, w, h) => {
    g.fillStyle = glass ? '#e08a2c' : '#1a1a1d'; g.fillRect(0, 0, w, h);
    g.fillStyle = glass ? '#1a1a1d' : '#cfd4dc'; g.fillRect(0, h * .12, w, h * .1);
  }) });
  return M.diode[key];
}
function bDiode(p) { const d = p.bodyMM, glass = /DO-35/i.test(p.package || '');
  return axial(p, diodeMat(p), M.diodeEnd[glass ? 'glass' : 'epoxy'], d ? (d.length - d.width) / MM : 1.9, d ? d.width / (2 * MM) : .48); }
// '4.7 nF' prints as 472: two digits, then the number of zeros in picofarads.
function capCode(value) { const m = /^([\d.]+)\s*([pnuµμ])F$/.exec(value || ''); if (!m) return '';
  const pf = Math.round(m[1] * { p: 1, n: 1e3 }[m[2]] || m[1] * 1e6), zeros = Math.floor(Math.log10(pf)) - 1; return zeros < 0 ? '' : Math.round(pf / 10 ** zeros) + String(zeros); }
// Clear 5 mm phototransistor. Pin 1 is the collector on the short lead, under the flat edge (-X).
function bPhoto(p) { const b = new B(), d = p.bodyMM, r = d ? d.width / (2 * MM) : .98, flange = d ? d.flange / (2 * MM) : 1.13, h = d ? d.height / MM : 3.39;
  const lip = 1 / MM, dome = h - r, chip = h * .5, hw = leadSpan(p) / 2, cut = Math.acos(r / flange), outline = new THREE.Shape();
  outline.absarc(0, 0, flange, Math.PI + cut, 3 * Math.PI - cut, false); outline.closePath();
  b.tube(M.silver, [V(-hw, -1.1, 0), V(-hw, chip - .3, 0)], .1); b.tube(M.silver, [V(hw, -1.4, 0), V(hw, chip - .1, 0)], .1);
  b.box(M.silver, .84, .12, .5, -hw + .28, chip - .24, 0); b.box(M.die, .34, .06, .34, -.1, chip - .15, 0); b.box(M.silver, .22, .34, .18, hw, chip - .2, 0);
  b.tube(M.gold, [V(-.1, chip - .12, 0), V(.16, chip + .14, 0), V(hw, chip - .03, 0)], .018);
  b.add(new THREE.ExtrudeGeometry(outline, { depth: lip, bevelEnabled: false, curveSegments: 24 }), M.clear, new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  b.cyl(M.clear, r, dome - lip, 0, (dome + lip) / 2, 0, 24, r, true);
  b.add(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.clear, new THREE.Matrix4().makeTranslation(0, dome, 0));
  return placeX(b.group(), p.pins[0], p.pins[1]); }
function bCap(p) { const b = new B(), d = p.bodyMM;
  if (d) b.sph(M.cer, 1, 0, .55 + d.height / (2 * MM), 0, d.length / (2 * MM), d.height / (2 * MM), d.width / (2 * MM));
  else b.sph(M.cer, 1, 0, 1.75, 0, 1, .92, .4);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .5), std('#ffffff', { transparent: true, depthWrite: false, map: chipTex(capCode(p.value) || p.value || '', 3) }));
  mark.position.set(0, d ? .55 + d.height / (2 * MM) : 1.75, d ? d.width / (2 * MM) + .01 : .41);
  const hw = leadSpan(p) / 2;
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, .9, 0), V(Math.sign(x) * Math.min(.6, hw), 1.2, 0)], .09)); const g = b.group(); g.add(mark); return placeX(g, p.pins[0], p.pins[1]); }
function bEcap(p) { const b = new B(), r = p.dia / 2 / MM, h = p.height / MM, hw = leadSpan(p) / 2;
  b.cyl(M.ecap, r, h, 0, h / 2 + .15, 0, 24, r, true); b.cyl(M.alu, r * .96, .08, 0, h + .15, 0, 24); b.cyl(M.black, r * .98, .1, 0, .16, 0, 24);
  b.box(M.dark, r * 1.4, .012, .035, 0, h + .196, 0); b.box(M.dark, .035, .012, r * 1.4, 0, h + .196, 0);
  for (const y of [.22, h + .12]) b.add(new THREE.TorusGeometry(r * .96, .065, 6, 24), M.alu, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y, 0));
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, .2, 0)], .09));
  // Cylinder UV u=.25 is local +X, the second (negative) lead.
  return placeX(b.group(), p.pins[0], p.pins[1]); }
function bLed(p) { const b = new B(), c = LED_HEX[p.color] || p.color, k = p.size / 3;
  const mat = lowQuality ? new THREE.MeshPhongMaterial({ color: col(c), shininess: 65, specular: col('#aaaaaa'), transparent: true, opacity: .62, depthWrite: false, emissive: col(c), emissiveIntensity: .04 }) : new THREE.MeshPhysicalMaterial({ color: col(c), roughness: .18, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, transparent: true, opacity: .62, depthWrite: false, emissive: col(c), emissiveIntensity: .04 });
  const d = p.bodyMM, r = d ? d.width / (2 * MM) : .6 * k, flange = d ? d.flange / (2 * MM) : .75 * k;
  const base = .3 * k, dome = d ? d.height / MM - r : 1.8 * k;
  {
    // The straight edge of the flange faces the cathode (+X).
    const outline = new THREE.Shape(), angle = Math.acos(r / flange);
    outline.absarc(0, 0, flange, angle, 2 * Math.PI - angle, false);
    outline.closePath();
    b.add(new THREE.ExtrudeGeometry(outline, { depth: base, bevelEnabled: false }), mat, new THREE.Matrix4().makeRotationX(-Math.PI / 2));
  }
  b.cyl(mat, r, dome - base, 0, (dome + base) / 2, 0, 22, r, true);
  b.add(new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, new THREE.Matrix4().makeTranslation(0, dome, 0));
  const hw = leadSpan(p) / 2; [-hw, hw].forEach(x => b.tube(M.silver, [V(x, x < 0 ? -1.4 : -1.1, 0), V(x, dome * .55, 0)], .09));
  b.cyl(M.silver, r * .42, .26, hw * .65, dome * .55, 0, 12, r * .55, true);
  b.box(M.silver, r * .35, dome * .38, .1, -hw, dome * .36, 0);
  b.rod(M.gold, V(-hw, dome * .55, 0), V(hw, dome * .65, 0), .025, 5);
  const g = placeX(b.group(), p.pins[0], p.pins[1]); g.userData.ledMat = mat; return g; }
function bTo92(p) { const b = new B(), r = .92, f0 = Math.asin(.51 / r), sh = new THREE.Shape();
  sh.absarc(0, 0, r, -f0, Math.PI + f0, false); sh.closePath();
  const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2); m.setPosition(0, 1.5, 0);
  b.add(new THREE.ExtrudeGeometry(sh, { depth: 1.9, bevelEnabled: false, curveSegments: 14 }), M.ic, m);
  const hw = leadSpan(p) / 2; [-1, 0, 1].forEach(x => b.tube(M.silver, [V(x * hw, -1.1, 0), V(x * hw, .75, 0), V(x * .5, 1.55, 0)], .09));
  return placeX(b.group(), p.pins[0], p.pins[2]); }
function bTo220(p) { const b = new B(), hw = leadSpan(p) / 2;        // printed face toward local +z, metal tab behind
  b.box(M.ic, 3.94, 3.6, 1.75, 0, 3.0, 0); b.box(M.alu, 3.94, 6.2, .5, 0, 4.3, -.85);
  const hm = new THREE.Matrix4().makeRotationX(Math.PI / 2); hm.setPosition(0, 6.2, -.85); b.add(new THREE.CylinderGeometry(.7, .7, .54, 18), M.dark, hm);
  [-1, 0, 1].forEach(x => b.tube(M.silver, [V(x * hw, -1.1, 0), V(x * hw, 1.25, 0)], .13)); return placeX(b.group(), p.pins[0], p.pins[2]); }
function bBuzzer(p) { const b = new B(), r = p.dia / 2 / MM, hw = leadSpan(p) / 2;
  const h = p.bodyMM ? p.bodyMM.height / MM : 3.7;
  b.cyl(M.black, r, h, 0, h / 2 + .1, 0, 36); b.cyl(M.ic, r * .85, .05, 0, h + .12, 0, 36); b.cyl(M.dark, .42, .06, 0, h + .13, 0, 18);
  b.box(M.white, .66, .03, .15, -hw + .05, h + .15, 0); b.box(M.white, .15, .03, .66, -hw + .05, h + .15, 0);
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, .2, 0)], .1)); return placeX(b.group(), p.pins[0], p.pins[1]); }
function bTact(p) { const b = new B(), xs = p.pins.map(q => q.c), zs = p.pins.map(q => q.r), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const vertical = (Math.max(...zs) - Math.min(...zs)) > (Math.max(...xs) - Math.min(...xs)), capMat = p.cap ? std(p.cap, { roughness: .4 }) : M.black;
  b.box(M.black, 2.4, 1.35, 2.4, cx, .7, cz); b.box(M.silver, 2.44, .08, 2.44, cx, 1.42, cz); b.cyl(capMat, .7, .62, cx, 1.76, cz, 20);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => b.cyl(M.dark, .13, .03, cx + sx, 1.47, cz + sz, 8));
  p.pins.forEach(q => { if (vertical) { const sz = Math.sign(q.r - cz); b.tube(M.silver, [V(q.c, -1.1, q.r), V(q.c, .45, q.r), V(q.c, .62, cz + sz * 1.15)], .1); }
    else { const sx = Math.sign(q.c - cx); b.tube(M.silver, [V(q.c, -1.1, q.r), V(q.c, .45, q.r), V(cx + sx * 1.15, .62, q.r)], .1); } });
  return b.group(); }
// Local X runs from the USB end to the ICSP end. Host row positions and
// the board envelope come from the same checked transform as the footprint.
function bNano(p) {
  const b = new B(), { c, r, x, y } = p.mount;
  const w = p.bodyMM.length / MM, d = p.bodyMM.width / MM;
  b.box(M.blue, w, .55, d, 0, 4.6, 0);
  for (const side of [-3, 3]) {
    b.box(M.black, 15, .96, 1, 0, 3.84, side);
    for (let i = -7; i <= 7; i++) {
      b.cyl(M.silver, .31, .09, i, 4.9, side, 12);
      b.box(M.gold, .22, 2.8, .22, i, 3.85, side);
    }
  }
  b.box(M.silver, 3.6, 1.55, 3.1, -w / 2 + 1.5, 5.65, 0);
  b.box(M.black, .08, 1, 2.5, -w / 2 - .31, 5.65, 0);
  b.box(M.ic, 2.9, .55, 2.9, -.6, 5.15, 0);
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    b.box(M.silver, .18, .14, .52, -1.72 + i * .32, 5, s * 1.6);
    b.box(M.silver, .52, .14, .18, -.6 + s * 1.6, 5, -1.12 + i * .32);
  }
  b.box(M.silver, 1.6, .6, 1.6, 3, 5.17, 0);
  b.cyl(M.red, .46, .35, 3, 5.6, 0, 16);
  b.box(M.black, 2, .85, 3, 7, 5.3, 0);
  for (const col of [6.5, 7.5]) for (const z of [-1, 0, 1]) b.box(M.gold, .22, 2, .22, col, 6.3, z);
  const obj = b.group();
  obj.position.set(c, 0, r);
  obj.rotation.y = -Math.atan2(y, x);
  return obj;
}
function bFhdr(p) { const b = new B(), n = p.pins.length, a = p.pins[0], z = p.pins[n - 1];
  if (a.r === z.r) b.box(M.black, n, 3.35, 1, (a.c + z.c) / 2, 1.675, a.r); else b.box(M.black, 1, 3.35, n, a.c, 1.675, (a.r + z.r) / 2);
  p.pins.forEach(q => { b.box(M.gold, .52, .025, .52, q.c, 3.355, q.r); b.box(M.dark, .37, .04, .37, q.c, 3.37, q.r); stub(b, q.c, q.r); }); return b.group(); }
function bMhdr(p) { const b = new B(), n = p.pins.length, a = p.pins[0], z = p.pins[n - 1];
  if (a.r === z.r) b.box(M.black, n, 1, 1, (a.c + z.c) / 2, .5, a.r); else b.box(M.black, 1, 1, n, a.c, .5, (a.r + z.r) / 2);
  p.pins.forEach(q => { b.box(M.gold, .25, 4.3, .25, q.c, 1.05, q.r); b.cyl(M.gold, .175, .2, q.c, 3.3, q.r, 4, .07); }); return b.group(); }
function chipTex(text, w) { return tex(Math.round(w * 64), 166, (g, W, Hh) => {
  let fs = 44; g.font = '700 ' + fs + 'px ui-monospace, Menlo, Consolas, monospace'; while (fs > 14 && g.measureText(text).width > W * .55) { fs -= 2; g.font = '700 ' + fs + 'px ui-monospace, Menlo, Consolas, monospace'; }
  g.fillStyle = '#a3a99f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, Hh / 2 + 2); }); }
// DIP chip in the local frame: long axis x, notch at -x, pin 1 at (-x, +z). yb = underside of the body, legTo = where the legs end.
function bChip(n, text, yb, legTo, w, d) { w = w || 3;
  const b = new B(), half = n / 2, len = d ? d.length / MM : half + .5, depth = d ? d.width / MM : w - .4, height = d ? d.height / MM : 1.3;
  const outline = new THREE.Shape(), notch = Math.min(.35, depth * .18);
  outline.moveTo(-len / 2, -depth / 2); outline.lineTo(len / 2, -depth / 2); outline.lineTo(len / 2, depth / 2); outline.lineTo(-len / 2, depth / 2); outline.lineTo(-len / 2, notch); outline.absarc(-len / 2, 0, notch, Math.PI / 2, -Math.PI / 2, true); outline.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: height - .28, bevelEnabled: true, bevelThickness: .14, bevelSize: .12, bevelSegments: 1, curveSegments: 12 }), M.ic);
  body.rotation.x = -Math.PI / 2; body.position.y = yb + .14; body.castShadow = true;
  const marking = new THREE.Mesh(new THREE.PlaneGeometry(len - .8, depth - .35), std('#ffffff', { roughness: .65, transparent: true, depthWrite: false, map: chipTex(text, len) })); marking.rotation.x = -Math.PI / 2; marking.position.set(0, yb + height + .005, 0);
  for (let i = 0; i < half; i++) [-1, 1].forEach(sg => {
    const x = -(half - 1) / 2 + i, z0 = sg * (depth / 2 - .05), z1 = sg * w / 2;
    const profile = [[z0, yb + .64, .44], [z1 - sg * .12, yb + .6, .44], [z1, yb + .42, .38], [z1, yb + .15, .24], [z1, legTo, .2]];
    const vertices = [];
    for (let j = 0; j < profile.length - 1; j++) {
      const [za, ya, wa] = profile[j], [zb, yb1, wb] = profile[j + 1];
      const corners = [[x-wa/2,ya,za-.05],[x+wa/2,ya,za-.05],[x+wa/2,ya,za+.05],[x-wa/2,ya,za+.05], [x-wb/2,yb1,zb-.05],[x+wb/2,yb1,zb-.05],[x+wb/2,yb1,zb+.05],[x-wb/2,yb1,zb+.05]];
      for (const [a,b0,c,d0] of [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[0,3,2,1],[4,5,6,7]]) for (const k of [a,b0,c,a,c,d0]) vertices.push(...corners[k]);
    }
    const leg = new THREE.BufferGeometry(); leg.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); leg.computeVertexNormals(); b.add(leg, M.silver);
  });
  for (const x of [-len * .31, len * .31]) {
    b.cyl(M.ic, .27, .012, x, yb + height + .008, 0, 20);
    b.add(new THREE.TorusGeometry(.25, .014, 4, 20), M.dark, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, yb + height + .012, 0));
  }
  b.cyl(M.dark, .16, .014, -len / 2 + .4, yb + height + .01, depth / 2 - .35, 16);
  const g = b.group(); g.add(body, marking); return g; }
function bDip(p) { const f = p.frame, b = new B(), half = f.n / 2, h = (half - 1) / 2, w = f.w, d = p.bodyMM, len = d ? d.length / MM : half + .4, g0 = new THREE.Group();
  if (p.socket) {
    const top = d ? d.height / MM : 1.5, end = len / 2 - .25;
    b.cyl(M.white, .11, .015, -h - .22, top + .02, w / 2 + .3, 12);
    [-1, 1].forEach(sg => b.bevel(M.black, len, top, d ? d.width / MM - w : 1, 0, top / 2, sg * w / 2, .1));
    b.box(M.black, .5, .9, w - 1, end, .45, 0); b.box(M.black, .5, .9, w - 1, 0, .45, 0);
    b.box(M.black, .5, .9, (w - 1) * .35, -end, .45, -(w - 1) * .325); b.box(M.black, .5, .9, (w - 1) * .35, -end, .45, (w - 1) * .325);
    for (let i = 0; i < half; i++) [-1, 1].forEach(sg => { const x = -h + i; b.box(M.brass, .44, .06, .44, x, top + .01, sg * w / 2); b.box(M.dark, .2, .07, .2, x, top + .02, sg * w / 2); stub(b, x, sg * w / 2); });
  } else for (let i = 0; i < half; i++) [-1, 1].forEach(sg => stub(b, -h + i, sg * w / 2));
  g0.add(b.group());
  if (p.chip || !p.socket) g0.add(bChip(f.n, p.chip || p.value || p.id, p.socket ? 1.75 : .55, p.socket ? 1.5 : -.2, w, p.socket ? undefined : d));
  return placeFrame(g0, f); }
function bZif(p) { const f = p.frame, b = new B(), n = f.n / 2, h = (n - 1) / 2, w = f.w, dep = w + 2.9;
  b.box(M.zifD, 2 * h + 4.8, 1.8, dep, -1.6, .9, 0); b.box(M.zif, 2 * h + 2.5, 1.2, dep - .4, -.45, 2.4, 0); b.box(M.zifD, 2.3, 2.7, dep, -h - 2.85, 1.35, 0);
  b.box(M.dark, 2 * h + 1.3, .06, .46, 0, 3.0, 0); b.box(M.dark, .5, .5, 1.2, -h - 3, 2.5, w / 2 + .85);
  for (let i = 0; i < n; i++) [-1, 1].forEach(sg => { const x = -h + i; b.box(M.dark, .5, .06, 1.15, x, 3.0, sg * w / 2); b.box(M.brass, .12, .05, .9, x, 2.99, sg * w / 2); stub(b, x, sg * w / 2); });
  b.cyl(M.white, .2, .04, -h - .95, 3.01, w / 2, 12);                       // pin-1 dot
  const g = placeFrame(b.group(), f);
  const lb = new B(); lb.cyl(M.silver, .2, 5, 0, 2.5, 0, 10); lb.cyl(M.zifD, .45, 1.5, 0, 5.4, 0, 14); lb.sph(M.zifD, .45, 0, 6.15, 0);
  const lever = lb.group(); lever.position.set(-h - 3, 2.3, w / 2 + .85); g.add(lever); g.userData.lever = lever; return g; }
function bChipInto(p) { const t = partById[p.into]; if (!t || !t.frame) { console.error('chip ' + p.id + ': "into" must name a dip or zif part'); return new THREE.Group(); }
  const f = t.frame, n = p.n || f.n, hs = (f.n / 2 - 1) / 2, hc = (n / 2 - 1) / 2, zif = t.type === 'zif';
  const top = t.bodyMM ? t.bodyMM.height / MM : zif ? 3 : 1.5;
  const chip = bChip(n, p.chipLabel, top + (zif ? .3 : .25), top, f.w, p.bodyMM); chip.position.x = -hs + p.offset + hc;
  const g = new THREE.Group(); g.add(chip); return placeFrame(g, f); }
function bTrimpot(p) { const b = new B(), hw = leadSpan(p) / 2; b.box(M.blue, 3.74, 3.94, 1.9, 0, 2.07, 0); b.cyl(M.brass, .45, .3, -1.3, 4.18, 0, 12); b.box(M.dark, .7, .04, .12, -1.3, 4.34, 0);
  [-1, 0, 1].forEach(x => b.tube(M.silver, [V(x * hw, -1.1, 0), V(x * hw, .2, 0)], .09)); return placeX(b.group(), p.pins[0], p.pins[2]); }
function bTerminal(p) { const b = new B(), n = p.pins.length, sp = n > 1 ? leadSpan(p) / (n - 1) : 2;
  const d = p.bodyMM, height = d ? d.height / MM : 3.9, depth = d ? d.width / MM : 3;
  b.box(M.green, d ? d.length / MM : sp * n, height, depth, 0, height / 2, 0);
  for (let i = 0; i < n; i++) {
    const x = -(n - 1) * sp / 2 + i * sp;
    b.cyl(M.silver, .55, .1, x, height + .02, -.2, 14);
    // Different screw angles keep the slots distinct from polarity markings.
    b.box(M.dark, .86, .04, .15, x, height + .08, -.2, (i % 2 ? -.32 : .23) * Math.PI);
    b.box(M.dark, 1.1, 1.3, .1, x, 1.2, (d ? -1 : 1) * depth / 2);
    b.tube(M.silver, [V(x, -1.1, 0), V(x, .2, 0)], .14);
  }
  const a = p.pins[0], z = p.pins[n - 1]; return n > 1 ? placeX(b.group(), a, z) : placeX(b.group(), a, { c: a.c + 1, r: a.r }); }
function bSlide(p) { const b = new B(), hw = leadSpan(p) / 2; b.box(M.alu, 3.4, 1.85, 1.73, 0, .93, 0); b.box(M.black, 1.1, 1.6, .8, -.7, 2.6, 0);
  [-1, 0, 1].forEach(x => b.tube(M.silver, [V(x * hw, -1.1, 0), V(x * hw, .2, 0)], .1)); return placeX(b.group(), p.pins[0], p.pins[2]); }
function bCrystal(p) { const b = new B(), hw = leadSpan(p) / 2; b.box(M.alu, 2.6, 1.38, 1.84, 0, .85, 0); [-1.3, 1.3].forEach(x => b.cyl(M.alu, .92, 1.38, x, .85, 0, 18));
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, .2, 0)], .09)); return placeX(b.group(), p.pins[0], p.pins[1]); }
function bLdr(p) { const b = new B(), d = p.bodyMM, r = (d ? d.width : 3.4) / (2 * MM), h = (d ? d.height : 1.8) / MM, hw = leadSpan(p) / 2, native = (p.pitch || 2.5) / (2 * MM);
  b.cyl(M.cer, r, h, 0, h / 2 + .15, 0, 24);
  for (let i = -2; i <= 2; i++) b.box(M.dark, r * 1.2, .04, .08, 0, h + .16, i * r * .28);
  [-1, 1].forEach(sign => b.tube(M.silver, [V(sign * native, .2, 0), V(sign * native, -.15, 0), V(sign * hw, -.45, 0), V(sign * hw, -1.1, 0)], .08));
  return placeX(b.group(), p.pins[0], p.pins[1]); }
function bNtc(p) { const b = new B(), d = p.bodyMM, l = d.length / MM, w = d.width / MM, h = d.height / MM, y = .55, grey = std('#858c93'), hw = leadSpan(p) / 2;
  const side = new THREE.SplineCurve([[0, 0], [.6, .03], [.93, .14], [1, .28], [.94, .42], [.79, .56], [.73, .72], [.68, .86], [.45, .96], [0, 1]].map(q => new THREE.Vector2(...q))).getPoints(22).map(q => new THREE.Vector2(Math.max(0, q.x), q.y));
  b.add(new THREE.LatheGeometry(side, 20), grey, new THREE.Matrix4().makeScale(l / 2, h, w / 2).setPosition(0, y, 0));
  b.sph(std('#2467b5'), 1, 0, y + h * .93, 0, l * .22, h * .075, w * .22);
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, 1.1, 0)], .12)); return placeX(b.group(), p.pins[0], p.pins[1]); }
// The leads leave the lens 1.27 mm apart and spread to neighbouring holes, so the lens stands clear of the board.
function bRgbLed(p) { const b = new B(), d = p.bodyMM, r = d.width / (2 * MM), flange = d.flange / (2 * MM), lift = 5 / MM, dome = lift + d.height / MM - r;
  const mat = lowQuality ? new THREE.MeshPhongMaterial({ color: col('#f1f3ee'), shininess: 50, transparent: true, opacity: .9 }) : new THREE.MeshPhysicalMaterial({ color: col('#f1f3ee'), roughness: .42, metalness: 0, clearcoat: .5, transparent: true, opacity: .9 });
  b.cyl(mat, flange, 1 / MM, 0, lift + .5 / MM, 0, 26); b.cyl(mat, r, dome - lift - 1 / MM, 0, (dome + lift + 1 / MM) / 2, 0, 24, r, true);
  b.add(new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat, new THREE.Matrix4().makeTranslation(0, dome, 0));
  [-1.5, -.5, .5, 1.5].forEach((x, i) => b.tube(M.silver, [V(x, i === 1 ? -1.4 : -1.1, 0), V(x, .3, 0), V(x / 2, 1.2, 0), V(x / 2, lift + .1, 0)], .09));
  return placeX(b.group(), p.pins[0], p.pins[3]); }
function bPiezo(p) { const b = new B(), d = p.bodyMM, r = d.width / (2 * MM), h = d.height / MM, cap = 2.1 / MM, hw = leadSpan(p) / 2;
  b.cyl(M.black, r, h - cap, 0, (h - cap) / 2 + .1, 0, 34); b.cyl(M.ic, r * .82, cap, 0, h - cap / 2 + .1, 0, 34); b.cyl(M.dark, r * .2, .03, 0, h + .11, 0, 18);
  [-hw, hw].forEach(x => b.tube(M.silver, [V(x, -1.1, 0), V(x, .2, 0)], .13)); return placeX(b.group(), p.pins[0], p.pins[1]); }
// On perfboard the frame sets position and angle. The breadboard centres pins itself.
const onFrame = (g, p) => p.frame ? placeFrame(g, p.frame) : g;
function topLabel(map, w, d, x, y, z) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std('#ffffff', { roughness: .7, transparent: true, depthWrite: false, map })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return m; }
function bRelay(p) { const b = new B(), d = p.bodyMM, l = d.length / MM, w = d.width / MM, h = d.height / MM;
  b.bevel(M.ic, l, h - .2, w, 0, h / 2 + .1, 0, .12); b.box(M.white, .14, .02, w * .62, -l / 2 + .45, h + .015, 0);
  [-3.5, -.5, 1.5, 3.5].forEach(x => [-1, 1].forEach(s => b.tube(M.silver, [V(x, -1.1, s * 1.5), V(x, .3, s * 1.5)], .09)));
  const g = b.group(); g.add(topLabel(chipTex(p.value || p.mpn || 'relay', l * .8), l * .8, w * .5, .3, h + .02, 0)); return onFrame(g, p); }
// Switch numbers and ON are on the side away from pin 1. A slider toward them is closed.
function bDipSw(p) { const b = new B(), d = p.bodyMM, l = d.length / MM, w = d.width / MM, h = d.height / MM, n = p.state.length;
  b.bevel(M.blue, l, h - .15, w, 0, h / 2 + .08, 0, .07);
  for (let i = 0; i < n; i++) { const x = i - (n - 1) / 2, on = p.state[i];
    b.box(M.dark, 1.27 / MM, .02, 4.06 / MM, x, h + .01, 0); b.box(M.white, 1.1 / MM, .89 / MM, 1.9 / MM, x, h + .45 / MM, on ? -1.02 / MM : 1.02 / MM);
    [-1, 1].forEach(s => b.tube(M.silver, [V(x, -1.1, s * 1.5), V(x, .3, s * 1.5)], .09)); }
  const g = b.group(); g.add(topLabel(tex(Math.round(l * 90), Math.round(w * 90), (ctx, W, H) => { ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 42px ui-monospace, Menlo, monospace';
    for (let i = 0; i < n; i++) ctx.fillText(String(i + 1), W / 2 + (i - (n - 1) / 2) * 90, 40); ctx.font = '700 30px ui-monospace, Menlo, monospace'; ctx.fillText('ON', W / 2, 84); }), l, w, 0, h + .012, 0)); return onFrame(g, p); }
const BUILD = { res: bRes, diode: bDiode, cap: bCap, ecap: bEcap, led: bLed, photo: bPhoto, ldr: bLdr, ntc: bNtc, rgbled: bRgbLed, piezo: bPiezo, relay: bRelay, dipsw: bDipSw, to92: bTo92, to220: bTo220, buzzer: bBuzzer, tact: bTact, fhdr: bFhdr, mhdr: bMhdr, dip: bDip, zif: bZif, chip: bChipInto, nano: bNano, trimpot: bTrimpot, terminal: bTerminal, slide: bSlide, crystal: bCrystal };
const CTX = { THREE, B, M, V, std, phong, tex, col, stub, placeX, placeFrame, wireMat, bChip, PITCH: MM, TH };
function buildPart(p) { if (BUILD[p.type]) return BUILD[p.type](p); const cp = CUSTOM[p.type]; if (cp && cp.build) return cp.build(CTX, p); console.error('No builder for part type "' + p.type + '" (' + p.id + ')'); return new THREE.Group(); }

/* what each part type is called, and how high its label floats */
const LEDNAME = p => (LED_HEX[p.color] ? p.color : 'LED');
const TYPE = {
  res: { title: p => p.id + ' · ' + CM.resistor(p.value).label + ' resistor', name: p => { const i = CM.resistor(p.value); return i.label + ' resistor' + (i.bands ? ' (' + i.bands.join('-') + ')' : ''); }, key: p => 'res' + p.value + (p.body || ''), y: 1.3 },
  diode: { title: p => p.id + ' · ' + (p.value || 'diode'), name: p => (p.value || '') + ' diode', key: p => 'diode' + (p.value || ''), y: 1.4 },
  cap: { title: p => p.id + ' · ' + (p.value || '') + ' ceramic capacitor', name: p => (p.value || '') + ' ceramic capacitor', key: p => 'cap', y: 3 },
  ecap: { title: p => p.id + ' · ' + (p.value || '') + ' electrolytic', name: p => (p.value || '') + ' electrolytic capacitor', key: p => 'ecap' + p.dia + 'x' + p.height, y: p => p.height / MM + .5 },
  led: { title: p => p.id + ' · ' + LEDNAME(p) + ' LED', name: p => LEDNAME(p) + ' ' + p.size + ' mm LED', key: p => 'led' + p.color + p.size, y: p => 2.2 * p.size / 3 + .5 },
  photo: { title: p => p.id + ' · ' + (p.value || '') + ' light sensor', name: p => (p.value || '') + ' phototransistor light sensor', key: p => 'photo', y: 3.9 },
  ldr: { title: p => p.id + ' · photoresistor', name: () => 'photoresistor', key: () => 'ldr', y: 2.2 },
  ntc: { title: p => p.id + ' · ' + p.value + ' thermistor', name: p => p.value + ' NTC thermistor', key: () => 'ntc', y: 3.6 },
  rgbled: { title: p => p.id + ' · RGB LED', name: () => '5 mm RGB LED', key: () => 'rgbled', y: 6 },
  piezo: { title: p => p.id + ' · piezo sounder', name: () => 'passive piezo sounder', key: () => 'piezo', y: 3.8 },
  relay: { title: p => p.id + ' · relay', name: p => (p.value || '') + ' relay', key: () => 'relay', y: 5.2 },
  dipsw: { title: p => p.id + ' · DIP switch', name: p => p.state.length + '-way DIP switch', key: p => 'dipsw' + p.state.join(), y: 4 },
  to92: { title: p => p.id + ' · ' + (p.value || 'transistor'), name: p => (p.value || 'TO-92') + ' transistor', key: p => 'to92', y: 3.7 },
  to220: { title: p => p.id + ' · ' + (p.value || 'TO-220'), name: p => (p.value || 'TO-220') + ' (TO-220)', key: p => 'to220', y: 7.6 },
  buzzer: { title: p => p.id + ' · buzzer', name: p => (p.value || '') + ' buzzer', key: p => 'buzzer', y: 4.1 },
  tact: { title: p => p.id + ' · ' + (p.value ? p.value + ' button' : 'push button'), name: p => '6 × 6 mm push button', key: p => 'tact' + (p.cap || ''), y: 2.4 },
  fhdr: { title: p => p.id + ' · ' + p.pins.length + '-pin female header', name: p => p.pins.length + '-pin female header', key: p => 'fhdr' + p.pins.length, y: 3.7 },
  nano: { title: p => p.id + ' · Arduino Nano', name: () => 'Classic Arduino Nano', key: () => 'nano', y: 6.8 },
  mhdr: { title: p => p.id + ' · ' + p.pins.length + '-pin male header', name: p => p.pins.length + '-pin male header', key: p => 'mhdr' + p.pins.length, y: 3.8 },
  dip: { title: p => p.id + ' · ' + p.frame.n + '-pin ' + (p.socket ? 'IC socket' : 'IC'), name: p => p.socket ? p.frame.n + '-pin IC socket' : (p.value || p.frame.n + '-pin IC'), key: p => 'dip' + p.frame.n + p.frame.w + (p.socket ? 's' : 'c') + (p.chip || ''), y: p => (p.chip || !p.socket) ? 3.5 : 1.9 },
  zif: { title: p => p.id + ' · ' + p.frame.n + '-pin ZIF socket', name: p => p.frame.n + '-pin ZIF socket', key: p => 'zif' + p.frame.n + p.frame.w, y: 3.5 },
  chip: { title: p => p.chipLabel, name: p => p.chipLabel, key: p => 'chip' + p.chipLabel, y: p => (partById[p.into] && partById[p.into].type === 'zif') ? 5.1 : 3.6 },
  trimpot: { title: p => p.id + ' · ' + (p.value || '') + ' trimmer', name: p => (p.value || '') + ' trimmer potentiometer', key: p => 'trimpot', y: 4.7 },
  terminal: { title: p => p.id + ' · ' + p.pins.length + '-way screw terminal', name: p => p.pins.length + '-way screw terminal', key: p => 'term' + p.pins.length, y: 4.3 },
  slide: { title: p => p.id + ' · slide switch', name: p => 'slide switch', key: p => 'slide', y: 3.7 },
  crystal: { title: p => p.id + ' · ' + (p.value || '') + ' crystal', name: p => (p.value || '') + ' crystal', key: p => 'crystal', y: 1.9 }
};
const typeOf = p => TYPE[p.type] || Object.assign({ title: q => q.id, name: q => q.type, key: q => q.type, y: 2.5 }, CUSTOM[p.type] || {});
const tv = (v, p) => typeof v === 'function' ? v(p) : v;

/* ---------- flat wires on the top side ---------- */
function curveOf(pts) { const cp = new THREE.CurvePath(); let last = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], da = p.clone().sub(pts[i - 1]), db = pts[i + 1].clone().sub(p);
    const fr = Math.min(.34, da.length() / 2, db.length() / 2), pa = p.clone().addScaledVector(da.normalize(), -fr), pb = p.clone().addScaledVector(db.normalize(), fr);
    if (pa.distanceTo(last) > 1e-4) cp.add(new THREE.LineCurve3(last, pa)); cp.add(new THREE.QuadraticBezierCurve3(pa, p.clone(), pb)); last = pb; }
  cp.add(new THREE.LineCurve3(last, pts[pts.length - 1].clone())); return cp; }
function bWire(w) { const YW = .34, P = w.path, n = P.length, pts = [V(P[0][0], .18, P[0][1])];
  P.forEach(q => pts.push(V(q[0], YW, q[1]))); pts.push(V(P[n - 1][0], .18, P[n - 1][1]));
  const cv = curveOf(pts), len = CM.gridLen(P);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(cv, Math.max(16, Math.round(len * 4) + n * 6), .25, 8, false), wireMat(w.color)); mesh.castShadow = true; mesh.receiveShadow = true;
  const b = new B(); [P[0], P[n - 1]].forEach(q => b.cyl(M.silver, .1, 1.2, q[0], -.5, q[1], 6));
  const g = b.group(); g.add(mesh); return g; }

/* ================= off-board modules (extras) =================
   Each builder returns { obj, pin(name) -> { p: world position of the socket/pin top, d: unit direction a plug leaves in } } */
function placeExtra(inner, e, defRot) { const out = new THREE.Group(); out.add(inner); out.rotation.y = e.rot !== undefined ? e.rot : defRot; out.position.set(e.pos[0], e.y || 0, e.pos[1]); return out; }
function xUno(e) { const b = new B(), z = v => 21 - v, hY = 1.675;      // 68.6 x 53.4 mm = 27 x 21 grid units
  const silk = tex(1024, 796, (g, W, Hh) => { const s = W / 27; g.fillStyle = '#0b7f86'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#e9f6f6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 15px system-ui, Arial, sans-serif';
    [['13', 11.4], ['12', 12.4], ['11', 13.4], ['10', 14.4], ['9', 15.4], ['8', 16.4], ['7', 18], ['6', 19], ['5', 20], ['4', 21], ['3', 22], ['2', 23], ['1', 24], ['0', 25]].forEach(([t, u]) => g.fillText(t, u * s, (21 - 18.7) * s));
    [['3V3', 14], ['5V', 15], ['GND', 16.5], ['VIN', 18], ['A0', 20], ['A1', 21], ['A2', 22], ['A3', 23], ['A4', 24], ['A5', 25]].forEach(([t, u]) => g.fillText(t, u * s, (21 - 2.3) * s));
    g.font = '600 13px system-ui, Arial, sans-serif'; g.fillText('DIGITAL (PWM ~)', 18.5 * s, (21 - 17.8) * s); g.fillText('POWER', 14.5 * s, (21 - 3.2) * s); g.fillText('ANALOG IN', 22.5 * s, (21 - 3.2) * s);
    g.font = 'italic 800 64px system-ui, Arial, sans-serif'; g.fillText('UNO', 17.5 * s, (21 - 12.6) * s); });
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(27, TH, 21), [M.pcbUno, M.pcbUno, std('#ffffff', { roughness: .5, map: silk }), M.pcbUno, M.pcbUno, M.pcbUno]);
  pcb.position.set(13.5, -TH / 2, 10.5); pcb.receiveShadow = true;
  const hdr = (u0, u1, v) => { b.box(M.black, u1 - u0 + 1, 3.35, 1, (u0 + u1) / 2, hY, z(v)); for (let u = u0; u <= u1 + 1e-6; u++) b.box(M.dark, .46, .04, .46, u, 3.36, z(v)); };
  hdr(7.4, 16.4, 20); hdr(18, 25, 20); hdr(11, 18, 1); hdr(20, 25, 1);
  b.box(M.alu, 6.3, 4.3, 4.7, .65, 2.15, z(14.95)); b.box(M.dark, .1, 3, 3.4, -2.5, 2.2, z(14.95));
  b.box(M.black, 5.3, 4.3, 3.5, 1.95, 2.15, z(2.95)); b.box(M.black, 14.4, 1.5, 4, 18, .75, z(6.5));
  b.cyl(M.alu, 1.2, 2.3, 6.4, 1.15, z(6.9), 20); b.cyl(M.alu, 1.2, 2.3, 9.2, 1.15, z(3.4), 20);
  b.box(M.alu, 4.3, 1.4, 1.8, 9.3, .7, z(11.4)); b.box(M.ic, 2.9, .45, 2.9, 8.2, .22, z(15.6));
  b.box(M.alu, 1.8, 1, 1.8, 2.6, .5, z(19.4)); b.cyl(M.red, .5, .5, 2.6, 1.2, z(19.4), 12);
  b.box(M.black, 1, 1, 3, 25.2, .5, z(10.3)); for (let i = 0; i < 3; i++)[0, 1].forEach(k => b.box(M.gold, .22, 3.2, .22, 24.7 + k, 1.6, z(9.3 + i)));
  b.box(M.ic, 2.6, .7, 2.5, 4.4, .35, z(8.8));
  const g = b.group(); g.add(pcb);
  const chip = bChip(28, 'ATMEGA328P', 1.75, 1.5, 3); chip.position.set(18, 0, z(6.5)); g.add(chip);
  const on = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .3), new THREE.MeshBasicMaterial({ color: 0x47ff7a })); on.position.set(23.2, .15, z(14.2)); g.add(on);
  g.position.set(-13.5, 0, -10.5); const inner = new THREE.Group(); inner.add(g); const obj = placeExtra(inner, e, Math.PI);
  const POWER = { IOREF: 12, RESET: 13, '3V3': 14, '5V': 15, GND: 16, GND2: 17, VIN: 18 }, TOP = { GND3: 10.4, AREF: 9.4, SDA: 8.4, SCL: 7.4 };
  const pin = name => { let u, v = 20; if (name in POWER) { u = POWER[name]; v = 1; } else if (name in TOP) u = TOP[name]; else if (/^A[0-5]$/.test(name)) { u = 20 + (+name[1]); v = 1; }
    else if (/^D\d+$/.test(name)) { const k = +name.slice(1); u = k >= 8 ? 24.4 - k : 25 - k; } else { console.error('Uno has no pin "' + name + '"'); u = 16; v = 1; }
    obj.updateMatrixWorld(true); return { p: g.localToWorld(V(u, 3.4, z(v))), d: V(0, 1, 0) }; };
  return { obj, pin, label: e.label || 'Uno', title: 'Arduino Uno R3', name: 'Arduino Uno R3', y: 5 }; }
function xLcd(e) { const b = new B();          // 1602 character LCD with an I2C backpack, 80 x 36 mm
  b.box(M.pcbLcd, 31.5, TH, 14.2, 0, -TH / 2, 0); b.box(M.lcdFrame, 28, 2.3, 9.5, 0, 1.15, .4);
  for (let i = 0; i < 16; i++) b.cyl(M.solder, .22, .12, -14 + i, .05, -6.2, 8);
  [[-14.7, -6], [14.7, -6], [-14.7, 6], [14.7, 6]].forEach(([x, z]) => b.cyl(M.dark, .55, .03, x, .02, z, 14));
  b.box(M.black, 16.5, TH, 7.5, -6.95, -2.0, -2.85); b.box(M.blue, 2.6, 2, 2.6, -3.5, -3.3, -2.5); b.box(M.ic, 4, .7, 3, -9, -2.6, -2.5);
  for (let i = 0; i < 4; i++) { b.box(M.black, 1, 1, 1, -15.2, -2.6, -4.4 + i); b.box(M.gold, 3.6, .25, .25, -17, -2.6, -4.4 + i); }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 232; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  const draw = lines => { const g = c.getContext('2d'); g.fillStyle = '#1a3fd0'; g.fillRect(0, 0, 1024, 232);
    const cw = 58, ch = 88, x0 = (1024 - 16 * cw) / 2, y0 = 22;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) { g.fillStyle = '#2a51e4'; g.fillRect(x0 + i * cw + 3, y0 + r * (ch + 12), cw - 6, ch);
      const chr = (lines[r] || '')[i]; if (chr && chr !== ' ') { g.fillStyle = '#f4f8ff'; g.font = '700 74px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(chr, x0 + i * cw + cw / 2, y0 + r * (ch + 12) + ch / 2 + 4); } }
    t.needsUpdate = true; };
  draw(e.lines || ['', '']);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(25.4, 5.75), new THREE.MeshBasicMaterial({ map: t })); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 2.31, .4);
  const g = b.group(); g.add(scr); g.rotation.x = e.tilt !== undefined ? e.tilt : .2; const obj = placeExtra(g, Object.assign({ y: 3.9 }, e), 0);
  const IDX = { GND: 0, VCC: 1, SDA: 2, SCL: 3 };
  const pin = name => { if (!(name in IDX)) console.error('LCD backpack has no pin "' + name + '"'); obj.updateMatrixWorld(true); const q = new THREE.Quaternion(); g.getWorldQuaternion(q); return { p: g.localToWorld(V(-16.2, -2.6, -4.4 + (IDX[name] || 0))), d: V(-1, 0, 0).applyQuaternion(q) }; };
  return { obj, pin, draw, label: e.label || 'LCD', title: '16 × 2 I2C LCD', name: '16×2 I2C LCD', y: 7, idle: e.lines || ['', ''] }; }
// generic breakout board: a coloured PCB with labelled header pins and optional blocks. Sizes in mm, origin at its top-left corner.
function xModule(e) { const b = new B(), w = e.size[0] / MM, d = e.size[1] / MM, pcbMat = std(e.color || '#1f4fa3', { roughness: .5 }), pins = {};
  const silk = tex(512, Math.max(64, Math.round(512 * d / w)), (g, W, Hh) => { g.fillStyle = e.color || '#1f4fa3'; g.fillRect(0, 0, W, Hh); const s = W / w; g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (e.text) { g.font = '700 ' + Math.round(Math.min(Hh * .2, W / (e.text.length * .62))) + 'px system-ui, Arial, sans-serif'; g.fillText(e.text, W / 2, Hh / 2); }
    g.font = '600 ' + Math.round(s * .62) + 'px system-ui, Arial, sans-serif';
    (e.headers || []).forEach(hd => hd.names.forEach((nm, i) => { const x = hd.from[0] / MM + (hd.dir === 'z' ? 0 : i), z = hd.from[1] / MM + (hd.dir === 'z' ? i : 0); const inward = hd.dir === 'z' ? [x < w / 2 ? 1.6 : -1.6, 0] : [0, z < d / 2 ? 1.1 : -1.1];
      if (hd.silk !== false) g.fillText(nm, (x + inward[0]) * s, (z + inward[1]) * s); })); });
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(w, TH, d), [pcbMat, pcbMat, std('#ffffff', { roughness: .5, map: silk }), pcbMat, pcbMat, pcbMat]); pcb.position.set(w / 2, -TH / 2, d / 2); pcb.receiveShadow = true;
  (e.blocks || []).forEach(k => { const mat = std(k.color || '#1d1e22', { roughness: .45 }); b.box(mat, k.size[0] / MM, k.size[1] / MM, k.size[2] / MM, k.at[0] / MM, k.size[1] / MM / 2, k.at[1] / MM); });
  (e.headers || []).forEach(hd => { const female = hd.kind !== 'male', top = female ? 3.4 : 1.0; hd.names.forEach((nm, i) => { const x = hd.from[0] / MM + (hd.dir === 'z' ? 0 : i), z = hd.from[1] / MM + (hd.dir === 'z' ? i : 0);
    if (female) { b.box(M.black, 1, 3.35, 1, x, 1.675, z); b.box(M.dark, .46, .04, .46, x, 3.36, z); } else { b.box(M.black, 1, 1, 1, x, .5, z); b.box(M.gold, .25, 4.5, .25, x, 1.15, z); }
    pins[nm] = V(x, top, z); }); });
  const g = b.group(); g.add(pcb); g.position.set(-w / 2, 0, -d / 2); const inner = new THREE.Group(); inner.add(g); const obj = placeExtra(inner, e, 0);
  const pin = name => { if (!pins[name]) { console.error('Module ' + e.id + ' has no pin "' + name + '"'); return { p: obj.position.clone(), d: V(0, 1, 0) }; } obj.updateMatrixWorld(true); return { p: g.localToWorld(pins[name].clone()), d: V(0, 1, 0) }; };
  return { obj, pin, label: e.label || e.id, title: e.title || e.id, name: e.name || e.title || e.id, y: 5 }; }
function xBatteryClip(e) {
  const b = new B();
  b.bevel(M.black, 10.2, .75, 6.3, 0, .4, 0, .24);
  b.bevel(M.ic, 9.8, .12, 5.9, 0, .8, 0, .04);
  b.cyl(M.silver, 1.05, .65, 2.5, 1.05, 0, 24);
  b.cyl(M.silver, 1.55, .65, -2.5, 1.05, 0, 6, 1.55, true);
  [-2.5, 2.5].forEach(x => b.add(new THREE.TorusGeometry(x < 0 ? 1.52 : 1.02, .08, 6, x < 0 ? 6 : 24), M.silver, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, 1.38, 0)));
  const ends = {};
  [['+', '#c52c24', -1], ['−', '#272a30', 1]].forEach(([name, color, sign]) => {
    const pts = [V(sign, .4, 2.8), V(sign, .4, 5), V(sign * 3, .4, 8), V(sign * 3, .4, 12)];
    b.tube(wireMat(color), pts, .25); b.rod(M.silver, pts[3], V(sign * 3, .4, 13.5), .1, 8); ends[name] = V(sign * 3, .4, 13.5);
  });
  const obj = placeExtra(b.group(), e, 0);
  return { obj, pin: name => { obj.updateMatrixWorld(true); return { p: obj.localToWorld((ends[name] || ends['−']).clone()), d: V(0, 0, 1) }; }, label: e.label || 'Battery clip', title: 'Insulated 9 V battery snap', name: '9 V battery clip', y: 2 };
}
const EXTRA = { uno: xUno, lcd1602: xLcd, module: xModule, batteryclip: xBatteryClip };
function bJumper(a, bEnd, color, opt) {            // a, bEnd: { p: where the plug enters, d: unit direction the plug body points away }
  const b = new B(), hl = 5.4, e1 = a.p.clone().addScaledVector(a.d, hl), e2 = bEnd.p.clone().addScaledVector(bEnd.d, hl);
  [[a, e1], [bEnd, e2]].forEach(([o, e]) => { b.rod(M.black, o.p, e, .5, 4, new THREE.BoxGeometry(.96, hl, .96)); });
  const span = e1.distanceTo(e2), k = 5 + span * .16 + (opt || 0);
  const c1 = e1.clone().addScaledVector(a.d, k), c2 = e2.clone().addScaledVector(bEnd.d, k);
  const cv = new THREE.CubicBezierCurve3(e1.clone().addScaledVector(a.d, -.3), c1, c2, e2.clone().addScaledVector(bEnd.d, -.3));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(cv, 48, .24, 8, false), wireMat(color)); mesh.castShadow = true;
  const g = b.group(); g.add(mesh); return g; }
const JPAL = ['#1f63d8', '#1c9a4b', '#f07a13', '#8a4fd3', '#e0569b', '#6fb1ff', '#8fdc7a', '#8b97a3', '#b3261e', '#27c2c2'];
const sigColor = s => { if (/^(5V|VCC|3V3|VIN|\+5V|\+3V3)$/i.test(s)) return '#d42a20'; if (/^GND/i.test(s)) return '#3a3a40'; if (/^SDA$/i.test(s)) return '#f2c21a'; if (/^SCL$/i.test(s)) return '#f4f4f0'; let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return JPAL[h % JPAL.length]; };

/* ================= scene assembly ================= */
const fx = { levers: [], leds: {}, lcds: {} };
const extraById = {};
let contactShadows;
let sceneR = 40, sceneC = V(CX, 0, CZ);
const reg = (o) => { o.obj.userData.el = o; o.obj.userData.by = o.obj.position.y; els.push(o); return o; };
const holesOf = p => (p.approx || ASBUILT) ? (PRJ.evidence === 'reported' ? 'position based on reported observations' : 'estimated position') : !p.pins.length ? '' : p.pins.length <= 4 ? p.pins.map(q => hole(q.c, q.r)).join(' · ') : hole(p.pins[0].c, p.pins[0].r) + ' … ' + hole(p.pins[p.pins.length - 1].c, p.pins[p.pins.length - 1].r);
const pinAt = (c, r) => { for (const p of parts) for (const q of p.pins) if (q.c === c && q.r === r) return { p, q }; return null; };

function buildScene() {
  makeMaterials();
  const bt = boardTextures();
  const board = new THREE.Mesh(new THREE.BoxGeometry(BW, TH, BH), [M.edge, M.edge, std('#ffffff', { roughness: STYLE.grain ? .68 : .32, map: bt.top, alphaTest: lowQuality ? 0 : .5 }), std('#ffffff', { roughness: STYLE.grain ? .62 : .32, map: bt.bot, alphaTest: lowQuality ? 0 : .5 }), M.edge, M.edge]);
  board.position.set(CX, -TH / 2, CZ); board.receiveShadow = true; boardG.add(board);
  const padMat = STYLE.ring === 'tin' ? M.silver : std('#c58248', { roughness: .38, metalness: .65 });
  const padGeometry = lowQuality ? new THREE.RingGeometry(.195, .36, 12) : new THREE.LatheGeometry([new THREE.Vector2(.19, -.04), new THREE.Vector2(.205, .035), new THREE.Vector2(.27, .045), new THREE.Vector2(.36, .012)].reverse(), 12).rotateX(Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeometry, padMat, COLS * ROWS * 2), padMatrix = new THREE.Matrix4();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) [0, 1].forEach(side => {
    padMatrix.makeRotationX(side ? Math.PI / 2 : -Math.PI / 2); padMatrix.setPosition(c, side ? -TH - .008 : .008, r); pads.setMatrixAt((r * COLS + c) * 2 + side, padMatrix);
  });
  pads.receiveShadow = true; boardG.add(pads);
  if (!lowQuality) {
    const boreMat = std(STYLE.ring === 'tin' ? '#8c969c' : '#91552e', { metalness: .7, roughness: .32, side: THREE.BackSide });
    const bores = new THREE.InstancedMesh(new THREE.CylinderGeometry(.19, .19, TH, 12, 1, true), boreMat, COLS * ROWS);
    const matrix = new THREE.Matrix4();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      matrix.makeTranslation(c, -TH / 2, r); bores.setMatrixAt(r * COLS + c, matrix);
    }
    bores.receiveShadow = true; boardG.add(bores);
  }


  parts.forEach(p => { const obj = buildPart(p); obj.userData.contactSize = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); boardG.add(obj); const T = typeOf(p);
    let cx, cz; if (p.pins.length) { const xs = p.pins.map(q => q.c), zs = p.pins.map(q => q.r); cx = (Math.min(...xs) + Math.max(...xs)) / 2; cz = (Math.min(...zs) + Math.max(...zs)) / 2; }
    else { const t = partById[p.into], f = t && t.frame; const g = f ? CM.frameToGrid(f, -(f.n / 2 - 1) / 2 + p.offset + ((p.n || f.n) / 2 - 1) / 2, 0) : [CX, CZ]; cx = g[0]; cz = g[1]; }
    if (p.mount) { cx = p.mount.c; cz = p.mount.r; }
    reg({ kind: 'part', step: SI(p.step), obj, p, title: p.title || tv(T.title, p), at: p.hosts ? 'in ' + p.hosts.join(' and ') : p.type === 'chip' ? 'in ' + p.into : holesOf(p), info: p.info, key: tv(T.key, p), name: p.name || tv(T.name, p), label: p.label !== undefined ? p.label : p.id, lp: V(cx, tv(T.y, p), cz) });
    if (p.type === 'zif') fx.levers.push({ id: p.id, obj }); if (p.type === 'led') fx.leds[p.id] = obj.userData.ledMat; });
  const contactMap = tex(64, 64, (g, w, h) => { const gradient = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gradient.addColorStop(0, 'rgba(0,0,0,.48)'); gradient.addColorStop(.55, 'rgba(0,0,0,.22)'); gradient.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gradient; g.fillRect(0, 0, w, h); });
  contactShadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), parts.length);
  boardG.add(contactShadows);
  wires.forEach((w, wi) => { const obj = bWire(w); boardG.add(obj); const P = w.path, a = P[0];
    const d0 = Math.abs(P[1][0] - a[0]) + Math.abs(P[1][1] - a[1]), k = Math.min(1.3 + (wi % 3) * 1.7, d0 / 2) / d0;       // stagger labels so neighbours don't stack
    reg({ kind: 'wire', step: SI(w.step), obj, w, title: 'Flat wire ' + w.id, at: P.map(q => hole(q[0], q[1])).join(' → '), info: (w.info ? w.info + '. ' : '') + 'Cut ' + CM.cutMM(P) + ' mm.', key: 'wire' + w.color, name: 'flat wire', label: w.id, lp: V(a[0] + (P[1][0] - a[0]) * k, .6, a[1] + (P[1][1] - a[1]) * k) }); });

  /* ---- solder side ---- */
  const yb = -TH, occ = [];
  parts.forEach(p => p.pins.forEach(q => occ.push([q.c, q.r]))); wires.forEach(w => { occ.push(w.path[0]); occ.push(w.path[w.path.length - 1]); });
  if (SOLDER.joints !== undefined && occ.length) { const cone = new THREE.LatheGeometry([new THREE.Vector2(.1, -.55), new THREE.Vector2(.13, -.35), new THREE.Vector2(.21, -.14), new THREE.Vector2(.36, -.025)], 12);
    const joints = new THREE.InstancedMesh(cone, M.solder, occ.length), mt = new THREE.Matrix4(); occ.forEach((q, i) => { mt.makeTranslation(q[0], yb, q[1]); joints.setMatrixAt(i, mt); });
    joints.castShadow = true; joints.receiveShadow = true;
    const jg = new THREE.Group(); jg.add(joints); boardG.add(jg);
    reg({ kind: 'bottom', step: SI(SOLDER.joints), obj: jg, title: 'Solder joints', at: occ.length + ' pads', info: 'One joint for every pin and wire end.', icon: 'ic', name: 'solder joints', count: occ.length, box: new THREE.Box3().setFromPoints(occ.map(q => V(q[0], yb, q[1]))) }); }
  if (bridges.length) { const bb = new B(); bridges.forEach(br => { const horiz = br.a[1] === br.b[1]; bb.sph(M.solder, .42, (br.a[0] + br.b[0]) / 2, yb - .16, (br.a[1] + br.b[1]) / 2, horiz ? 2.0 : .8, .5, horiz ? .8 : 2.0); });
    const bg = bb.group(); boardG.add(bg);
    reg({ kind: 'bottom', step: SI(SOLDER.bridges !== undefined ? SOLDER.bridges : SOLDER.joints), obj: bg, title: 'Solder bridges', at: bridges.length + ' pad pairs', info: 'Each joins two leads that sit in neighbouring holes.', icon: 'ic', name: 'solder bridges', count: bridges.length }); }
  if (links.length) { const lb = new B(); links.forEach(l => { const pts = l.path.map(q => V(q[0], yb - .14, q[1])); lb.tube(M.silver, pts, .12); [pts[0], pts[pts.length - 1]].forEach(e => lb.sph(M.solder, .36, e.x, yb - .12, e.z, 1, .6, 1)); });
    const lg = lb.group(); boardG.add(lg);
    reg({ kind: 'bottom', step: SI(SOLDER.folds !== undefined ? SOLDER.folds : SOLDER.joints), obj: lg, title: 'Folded leads', at: links.length + ' links', info: 'Leads bent flat along the board to a pad two or more holes away.', icon: 'ic bare', name: 'folded leads', count: links.length }); }
  const occSet = new Set(occ.map(q => q[0] + ',' + q[1])); bridges.forEach(br => { occSet.add(br.a[0] + ',' + br.a[1]); occSet.add(br.b[0] + ',' + br.b[1]); });
  rails.forEach(R => { const mat = M.silver, rb = new B();
    R.paths.forEach(p => { rb.tube(mat, p.map(q => V(q[0], yb - .17, q[1])), .15);
      for (let i = 0; i < p.length - 1; i++) { const a = p[i], c = p[i + 1], n = Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]); for (let k = 0; k <= n; k++) { const x = a[0] + Math.sign(c[0] - a[0]) * k, z = a[1] + Math.sign(c[1] - a[1]) * k; if (occSet.has(x + ',' + z)) rb.sph(M.solder, .34, x, yb - .2, z, 1, .7, 1); } } });
    const g = rb.group(), { lengthMM, trimMM, cutMM } = CM.railLengths(R.paths); boardG.add(g);
    const stock = cutMM + ' mm total (' + lengthMM + ' mm route + ' + trimMM + ' mm for trimming)';
    reg({ kind: 'bottom', step: SI(R.step), obj: g, title: R.label, at: R.paths.map(p => p.map(q => hole(q[0], q[1])).join(' → ')).join('  |  '), info: 'Bare tinned wire on the solder side, about ' + stock + '.', icon: 'ic bare', name: 'bare wire for the ' + R.label + ', ' + stock, count: 1 }); });
  // free-form underside wires, used when modelling an existing board from photos. Points are [x, z] in top-view grid units.
  under.forEach(w => { const bare = !!w.bare, pts = w.pts.map(q => V(q[0], bare ? yb - .16 : yb - .38, q[1])), cv = new THREE.CatmullRomCurve3(pts);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(cv, 40, bare ? .13 : .3, 8, false), bare ? M.silver : wireMat(w.color || '#f2cf1d')); mesh.castShadow = true;
    const eb = new B(); [pts[0], pts[pts.length - 1]].forEach(e => eb.sph(M.solder, .5, e.x, yb - .15, e.z, 1, .55, 1)); const g = eb.group(); g.add(mesh); boardG.add(g);
    const m = pts[Math.floor(pts.length / 2)];
    reg({ kind: 'bottom', step: SI(w.step), obj: g, title: (bare ? 'Bare wire ' : 'Wire ') + w.id, at: (PRJ.evidence === 'reported' ? 'reported path' : w.confidence === 'observed' ? 'traced from the photo' : 'estimated path'), info: w.note, icon: 'ic bare', name: bare ? 'bare wires' : 'insulated wires', label: w.id, lp: V(m.x, yb - .9, m.z) }); });

  /* ---- off-board modules and jumpers ---- */
  extras.forEach((e, i) => { if (!EXTRA[e.type]) { console.error('No builder for extra type "' + e.type + '"'); return; }
    if (!e.pos) e.pos = [COLS + 22, CZ + (i % 2 ? -14 : 12)];
    const x = EXTRA[e.type](e); extraG.add(x.obj); x.obj.updateMatrixWorld(true); extraById[e.id] = x; x.e = e;
    if (x.draw) fx.lcds[e.id] = x;
    reg({ kind: 'extra', world: true, step: SI(e.step), obj: x.obj, title: e.title || x.title, at: 'off-board', info: e.info, key: 'x' + e.type + (e.type === 'module' ? e.id : ''), name: e.name || x.name, label: x.label, lp: V(e.pos[0], x.y, e.pos[1]), extra: e }); });
  const up = V(0, 1, 0);
  const endOf = t => { if (t.hole) { const hit = pinAt(t.hole[0], t.hole[1]); return { p: V(t.hole[0], hit && hit.p.type === 'mhdr' ? 1.0 : 3.4, t.hole[1]), d: up, board: true }; }
    const x = extraById[t.extra]; if (!x) { console.error('Jumper end names unknown extra "' + t.extra + '"'); return { p: V(0, 0, 0), d: up }; } return x.pin(t.pin); };
  jumpers.forEach((j, i) => { const a = endOf(j.from), z = endOf(j.to);
    const obj = bJumper(a, z, j.color || sigColor(j.sig), (i % 5) * 1.6); extraG.add(obj);
    reg({ kind: 'extra', world: true, jumper: j, step: SI(j.step), obj, title: 'Jumper · ' + j.sig, at: endText(j.from) + ' → ' + endText(j.to), info: (j.kind || 'M-M') + ' Dupont jumper.' + (j.info ? ' ' + j.info : ''), key: 'jumper', name: (j.kind || 'M-M') + ' jumper' }); });

  /* ---- lights, sized to the whole scene ---- */
  scene.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(pivot); if (extraG.children.length) all.union(new THREE.Box3().setFromObject(extraG));
  sceneC = all.getCenter(new THREE.Vector3()); sceneC.y = 0; sceneR = Math.max(all.getSize(new THREE.Vector3()).length() / 2, 14);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7c8794, .48));
  const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(sceneC.x + sceneR * .55, sceneR * 1.6, sceneC.z + sceneR * .9); key.target.position.copy(sceneC); scene.add(key, key.target);
  key.castShadow = true; key.shadow.mapSize.set(innerWidth <= 600 ? 1024 : 2048, innerWidth <= 600 ? 1024 : 2048); const sc = key.shadow.camera, R = sceneR * 1.25; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = sceneR * 5; key.shadow.bias = -.0006; key.shadow.normalBias = .04;
  const fill = new THREE.DirectionalLight(0xdfe9ff, .55); fill.position.set(sceneC.x - sceneR, sceneR * .7, sceneC.z - sceneR * .5); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffebcf, .45); rim.position.set(sceneC.x, sceneR * .8, sceneC.z - sceneR); scene.add(rim);
  const underL = new THREE.DirectionalLight(0xffffff, .35); underL.position.set(sceneC.x - 10, -sceneR, sceneC.z + 20); scene.add(underL);
}

/* ================= thumbnails for the parts box ================= */
const thumbs = {};
function makeThumbs() {
  let tr; try { tr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return; }
  tr.setSize(160, 160, false); tr.outputEncoding = THREE.sRGBEncoding; tr.toneMapping = THREE.ACESFilmicToneMapping; tr.toneMappingExposure = .78;
  // Some browsers reuse the first WebGL canvas snapshot for multiple toDataURL
  // calls in one frame. Read each completed draw and flip WebGL's bottom-up rows.
  const gl = tr.getContext(), tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const ctx = tile.getContext('2d'), pixels = ctx.createImageData(160, 160);
  const rgba = new Uint8Array(pixels.data.length);
  const sc = new THREE.Scene(); sc.environment = M.environment.texture; sc.add(new THREE.HemisphereLight(0xffffff, 0x8a94a0, 1.15)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(3, 6, 4); sc.add(d);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 900), holder = new THREE.Group(); sc.add(holder);
  const defs = {};
  els.forEach(o => { if (!o.key || defs[o.key]) return;
    if (o.kind === 'part') defs[o.key] = () => buildPart(o.p);
    else if (o.kind === 'wire') defs[o.key] = () => bWire({ path: [[0, 0], [5, 0], [5, 3]], color: o.w.color });
    else if (o.jumper) defs[o.key] = () => bJumper({ p: V(0, 0, 0), d: V(0, 1, 0) }, { p: V(7, 0, 0), d: V(0, 1, 0) }, '#f2c21a', 0);
    else if (o.extra) defs[o.key] = () => EXTRA[o.extra.type](Object.assign({}, o.extra, { pos: [0, 0] })).obj; });
  Object.keys(defs).forEach(k => { const g = defs[k](); holder.add(g); g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g); if (box.isEmpty()) { holder.remove(g); return; }
    const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2 * 1.02;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.position.copy(c).add(V(.55, .75, .8).normalize().multiplyScalar(300)); cam.lookAt(c); cam.updateProjectionMatrix();
    tr.render(sc, cam);
    gl.readPixels(0, 0, 160, 160, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    const stride = 160 * 4;
    for (let y = 0; y < 160; y++)
      pixels.data.set(rgba.subarray(y * stride, (y + 1) * stride), (159 - y) * stride);
    ctx.putImageData(pixels, 0, 0);
    thumbs[k] = tile.toDataURL('image/png');
    holder.remove(g); });
  tr.dispose(); if (tr.forceContextLoss) tr.forceContextLoss();
}

/* ================= state, highlight, camera ================= */
let pinnedSolder = false;
let cur = 0, flipT = 0, flipV = 0, manualFlip = null, labelsOn = true, hlT0 = 0;
const hlMap = new Map(), hlList = []; let hlActive = [];
function hlMat(m) { if (!hlMap.has(m)) { const c = m.clone(); c.emissive = col('#ffae00'); c.emissiveIntensity = .1; hlMap.set(m, c); hlList.push(c); } return hlMap.get(m); }
function setHL(o, on) { o.obj.traverse(n => { if (!n.isMesh || Array.isArray(n.material) || n.material.isMeshBasicMaterial || n.material.transparent) return;
  if (on && !n.userData.m0) { n.userData.m0 = n.material; n.material = hlMat(n.material); } else if (!on && n.userData.m0) { n.material = n.userData.m0; n.userData.m0 = null; } }); }
const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;


let camAnim = null;
function flyTo(target, dist, dir, dur) { if (!has3d) return; const p1 = target.clone().addScaledVector(dir.clone().normalize(), dist), p0 = camera.position.clone(), t0 = controls.target.clone();
  const a = { t0: performance.now(), dur: reduce ? 0 : (dur || 900), fn: k => { const e = ease(k); camera.position.lerpVectors(p0, p1, e); controls.target.lerpVectors(t0, target, e); }, cam: true };
  if (camAnim) { const i = anims.indexOf(camAnim); if (i >= 0) anims.splice(i, 1); } camAnim = a; if (a.dur === 0) { a.fn(1); need = true; } else anims.push(a); }
function fitDist(r) { const v = THREE.MathUtils.degToRad(camera.fov) / 2, h = Math.atan(Math.tan(v) * camera.aspect); return r / Math.sin(Math.min(v, h)); }
function focusStep() { if (!has3d) return; const st = steps[cur], list = els.filter(o => o.step === cur);
  let c, r, dir;
  if (adapter) {
    const { target, distance, direction } = board.frame(camera, cur ? list : []);
    flyTo(target, distance, direction, 800);
    return;
  }
  if (options.catalogue) {
    c = V(CX, 0, CZ); dir = V(0, 1, .42);
    r = Math.max(BW / 2 / Math.max(camera.aspect, 1), BH / 2) * 1.24;
  }
  else if (st.view) { c = V(st.view.at[0], 0, st.view.at[1]); r = st.view.radius || 14; dir = st.view.dir ? V(st.view.dir[0], st.view.dir[1], st.view.dir[2]) : V(0, .86, .5); }
  else if (extras.length && st.phase === 'finish' && cur === steps.length - 1) {
    // Include the remote boards and their cables on the final inspection.
    c = sceneC.clone(); r = sceneR; dir = V(0, .95, .32);
  }
  else if (cur === 0) { c = sceneC.clone(); r = sceneR * (extras.length ? .84 : .99); dir = extras.length ? V(-.28, .62, .74) : V(-.12, .8, .6); }
  else if (!list.length) { c = V(CX, 0, CZ); r = Math.hypot(BW, BH) / 2 * 1.12; dir = V(0, .9, .44); }
  else { // bounding box of this step's things in board coordinates, then mapped through the flip the step ends in
    const box = new THREE.Box3(); list.forEach(o => { const saveY = o.obj.position.y; o.obj.position.y = o.obj.userData.by; o.obj.updateMatrixWorld(true);
      const b = o.box ? o.box.clone() : new THREE.Box3().setFromObject(o.obj); o.obj.position.y = saveY; if (!b.isEmpty()) { if (!o.world && !o.box) b.applyMatrix4(new THREE.Matrix4().copy(boardG.matrixWorld).invert()); box.union(b); } });
    c = box.getCenter(new THREE.Vector3()); r = Math.max(box.getSize(new THREE.Vector3()).length() / 2 * 1.08, 5.5);
    const willFlip = (manualFlip !== null ? manualFlip : !!st.flip);
    if (list.some(o => o.world)) dir = V(-.2, .72, .66); else { if (willFlip) { c.y = -TH - c.y; c.z = 2 * CZ - c.z; } dir = V(0, .86, .5); c.y = 0; }
    if (st.flip) { c = V(CX, 0, CZ); r = Math.hypot(BW, BH) * .5; dir = V(-.15, .8, .6); }
  }
  flyTo(c, fitDist(r), dir, 950); }

function applyFx(i) { const cover = i === 0; let f = steps[i].fx; if (!f && cover) f = steps[steps.length - 1].fx; f = f || {};
  fx.levers.forEach(L => { L.target = (f.lever && f.lever[L.id] === 'closed') ? 1 : 0; });
  Object.keys(fx.leds).forEach(id => { fx.leds[id].emissiveIntensity = (f.led && f.led.indexOf(id) >= 0) ? .65 : .04; });
  Object.keys(fx.lcds).forEach(id => { fx.lcds[id].draw((f.lcd && f.lcd[id]) || fx.lcds[id].idle); }); }

function applyStep(i, animate) {
  i = Math.max(0, Math.min(steps.length - 1, i));
  if (contactShadows) {
    const matrix = new THREE.Matrix4();
    els.filter(o => o.kind === 'part').forEach((o, index) => {
      const size = o.obj.userData.contactSize;
      // The registered centre includes mounted modules and socket offsets.
      const {x, z} = o.lp;
      const shown = i === 0 || o.step <= i;
      matrix.makeScale(shown ? Math.max(size.x, .8) * 1.35 : 0, 1, shown ? Math.max(size.z, .8) * 1.35 : 0); matrix.setPosition(x, .035, z); contactShadows.setMatrixAt(index, matrix);
    });
    contactShadows.instanceMatrix.needsUpdate = true;
  }
  if (has3d) renderer.shadowMap.needsUpdate = true;
  // A jump in the strip cancels pending insertions, including staggered starts.
  anims.length = 0; camAnim = null;
  const prev = cur; cur = i; manualFlip = pinnedSolder ? true : null;
  const cover = i === 0, st = steps[i];
  hlActive.forEach(o => setHL(o, false)); hlActive = [];
  els.forEach(o => { const vis = ASBUILT || cover || o.step <= i; o.obj.visible = vis; o.obj.position.y = o.obj.userData.by;
    if (!cover && o.step === i) { setHL(o, true); hlActive.push(o);
      if (animate && has3d && !ASBUILT && !reduce) {
        const lift = (o.kind === 'bottom' ? -7 : 7) * (adapter ? MM : 1);
        const delay = Math.min((hlActive.length - 1) * 70, 700) + (st.flip && !steps[prev].flip ? 500 : 0);
        const place = k => { o.obj.position.y = o.obj.userData.by + lift * (1 - ease(k)); };
        place(0);
        anims.push({ t0: performance.now() + delay, dur: 520, fn: place });
      }
    }
  });
  hlT0 = performance.now();
  flipT = st.flip ? 1 : 0; applyFx(i);
  if (adapter) {
    board.select(i, hlActive);
    buildLabels(); closeInspect(); focusStep(); need = true;
    return;
  }
  $('#vFlip').setAttribute('aria-pressed', String(!!st.flip));
  renderPanel(); updateView(); buildLabels(); closeInspect(); focusStep(); need = true;
  try { localStorage.setItem('cbm-step-' + PRJ.meta.id, String(i)); } catch (e) {}
}

/* ================= instruction panel ================= */
function updateView() {
  const flipped = manualFlip !== null ? manualFlip : !!steps[cur].flip;
  $('#vTop').setAttribute('aria-pressed', String(!flipped));
  $('#vFlip').setAttribute('aria-pressed', String(flipped));
  if ($('#announcement')) $('#announcement').textContent = (cur ? 'Step ' + cur + ' of ' + (steps.length - 1) : 'Overview') + ': ' + steps[cur].title + '. ' + (flipped ? 'Solder side.' : 'Component side.');
  if (!has3d && $('#fallback')) {
    $('#fallback').src = drawing(cur, flipped);
    $('#fallback').alt = steps[cur].title + ' — ' + (flipped ? 'solder side, row A at bottom' : 'component side, row A at top');
  }
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function partsBox(i) {
  if (!has3d) {
    const items = parts.filter(p => i === 0 || SI(p.step) === i);
    return items.length ? '<div class="box">' + items.map(p => '<div class="pc">1× ' + esc(p.id + ' · ' + (p.description || p.type)) + '</div>').join('') + '</div>' : '';
  }
  if (i === 0) return ''; const groups = new Map();
  els.filter(o => o.step === i).forEach(o => { const k = o.kind === 'wire' ? 'wire' : (o.key || o.name) + '|' + o.name; if (!groups.has(k)) groups.set(k, { o, n: 0, mm: 0 }); const g = groups.get(k); g.n += o.count || 1; if (o.kind === 'wire') g.mm += CM.cutMM(o.w.path); });
  if (!groups.size) return '';
  let h = '<div class="box" aria-label="Parts for this ' + WORD + '">';
  groups.forEach(g => { const o = g.o, img = o.key && thumbs[o.key] ? '<img alt="" src="' + thumbs[o.key] + '">' : '<span class="' + (o.icon || 'ic') + '"></span>';
    const name = o.kind === 'wire' ? 'flat wire' + (g.n > 1 ? 's' : '') + ', ' + g.mm + ' mm in total' : o.name;
    h += '<div class="pc">' + img + '<span class="q">' + g.n + '×</span><span class="n">' + esc(name) + '</span></div>'; });
  return h + '</div>'; }
const tableHtml = (title, head, rows, open, mono) => '<details' + (open === false ? '' : ' open') + '><summary>' + title + '</summary><div class="tw"><table><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' +
  rows.map(r => '<tr>' + r.map((c, k) => '<td' + (mono && mono.indexOf(k) >= 0 ? ' class="m"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</table></div></details>';
// Text instructions must work even if WebGL never constructed the scene.
function endText(t) {
  if (t.hole) return hole(t.hole[0], t.hole[1]);
  const mod = extras.find(e => e.id === t.extra);
  return (mod && mod.label || t.extra) + ' ' + t.pin;
}
function details(i) { const st = steps[i]; let h = '';
  const ws = wires.filter(w => SI(w.step) === i);
  if (ws.length) h += tableHtml('Wire list (' + ws.length + ')', ['Wire', 'From', 'Via', 'To', 'Cut'], ws.map(w => { const P = w.path; return ['<span class="dot" style="background:' + w.color + '"></span>' + w.id, hole(P[0][0], P[0][1]), P.slice(1, -1).map(q => hole(q[0], q[1])).join(' → ') || 'straight', hole(P[P.length - 1][0], P[P.length - 1][1]), CM.cutMM(P) + ' mm']; }), true, [1, 2, 3]);
  if (links.length && SI(SOLDER.folds || SOLDER.joints) === i) { const o = links.filter(l => l.list !== false);
    if (o.length) h += tableHtml(o.length === links.length ? 'Folded leads (' + o.length + ')' : 'The ' + o.length + ' other folds', ['Lead', 'Route through these holes'], o.map(l => [l.what, l.path.map(q => hole(q[0], q[1])).join(' → ')]), true, [1]); }
  const js = jumpers.filter(j => SI(j.step) === i);
  if (js.length) h += tableHtml('Jumper list (' + js.length + ')', ['From', 'Signal', 'To', 'Plugs'], js.map(j => [esc(endText(j.from)), '<span class="dot" style="background:' + (j.color || sigColor(j.sig)) + '"></span>' + j.sig, esc(endText(j.to)), j.kind || 'M-M']), true, [0, 2]);
  (st.tables || []).forEach(t => { h += tableHtml(t.title, t.head, t.rows, !has3d && t.textOpen ? true : t.open, t.mono); });
  return h; }
function renderPanel() { const st = steps[cur], tone = st.tone || (st.phase === 'solder' || st.phase === 'finish' ? st.phase : '');
  const jointsEl = els.find(o => o.title === 'Solder joints');
  const say = st.say.replace(/\{joints\}/g, jointsEl ? jointsEl.count : 0).replace(/\{bridges\}/g, bridges.length).replace(/\{folds\}/g, links.length);
  $('#sheet').innerHTML = '<div class="head"><div class="num">' + (cur === 0 ? '★' : cur) + '</div><div><div class="phase ' + tone + '"><i></i>' + (PHASES[st.phase] || st.phase) + (cur ? ' · ' + WORD + ' ' + cur + ' of ' + (steps.length - 1) : '') + '</div><h1>' + st.title + '</h1></div></div>' +
    (ASBUILT ? '<div class="estimate">Estimated from photos · Electrical checks skipped</div>' : '') +
    '<div class="say">' + say + '</div>' + partsBox(cur) + (st.tip ? '<div class="tip">' + st.tip + '</div>' : '') + details(cur);
  $('#sheet').scrollTop = 0;
  $('#prev').disabled = cur === 0; $('#next').disabled = cur === steps.length - 1; $('#next').textContent = cur === 0 ? 'Start ›' : 'Next ›';
  document.querySelectorAll('#strip button').forEach((b, n) => { if (n === cur) { b.setAttribute('aria-current', 'step'); const s = $('#strip'); s.scrollTo({ left: b.offsetLeft - s.clientWidth / 2 + b.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' }); } else b.removeAttribute('aria-current'); }); }
function drawing(index, flipped) {
  if (options.drawingBase !== undefined) return options.drawingBase + 'step-' + index + '-' + (flipped ? 'solder' : 'top') + '.svg';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CM.placementDiagram(PRJ, index, flipped));
}
function buildStrip() { const s = $('#strip'); steps.forEach((st, n) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n === 0 ? '★' : n; b.className = st.tone || st.phase; 
  const preview = new Image();
  preview.alt = '';
  preview.src = drawing(n, !!st.flip);
  b.prepend(preview);
  b.setAttribute('aria-label', n === 0 ? 'Overview' : WORD + ' ' + n + ': ' + st.title); b.addEventListener('click', () => applyStep(n, true)); s.appendChild(b); }); }

/* ================= labels + tap to inspect ================= */
let labs = [];
function buildLabels() { const box = adapter ? $('.tags') : $('#labels'); box.innerHTML = ''; labs = []; if (!labelsOn || !has3d) return;
  hlActive.filter(o => o.label && o.lp).forEach(o => { const d = document.createElement(adapter ? 'span' : 'div'); d.className = 'lab'; d.textContent = o.label; box.appendChild(d); labs.push({ d, o }); }); }
const tmp = new THREE.Vector3();
function placeLabels() { if (!labs.length) return; const w = canvas.clientWidth, h = canvas.clientHeight, placed = [];
  labs.forEach(L => { const o = L.o; tmp.copy(o.lp); if (adapter) tmp.y += o.obj.position.y - o.obj.userData.by; else if (!o.world) { tmp.y += o.obj.position.y - o.obj.userData.by; boardG.localToWorld(tmp); } tmp.project(camera);
    L.on = !(tmp.z > 1 || !o.obj.visible); L.x = (tmp.x + 1) / 2 * w; L.y = (1 - tmp.y) / 2 * h; if (!L.w) { L.w = L.d.offsetWidth || 30; L.h = L.d.offsetHeight || 17; } });
  // labels of neighbouring parts would stack on top of each other, so push each one up until it is clear of those already placed
  labs.filter(L => L.on).sort((a, b) => b.y - a.y || a.x - b.x).forEach(L => { let y = L.y, moved = true, guard = 0;
    while (moved && guard++ < 12) { moved = false; for (const q of placed) if (Math.abs(q.x - L.x) < (q.w + L.w) / 2 + 2 && Math.abs(q.y - y) < L.h + 1) { y = q.y - L.h - 2; moved = true; } }
    L.py = y; placed.push({ x: L.x, y, w: L.w }); });
  labs.forEach(L => { if (!L.on) { L.d.style.display = 'none'; return; } L.d.style.display = ''; L.d.style.left = L.x.toFixed(1) + 'px'; L.d.style.top = L.py.toFixed(1) + 'px'; L.d.style.setProperty('--stem', Math.round(7 + L.y - L.py) + 'px'); }); }
function closeInspect() { if (adapter) board.inspect(null); else $('#inspect').hidden = true; }
function inspect(o, pt) {
  canvas.dispatchEvent(new CustomEvent('cbm-inspect', {detail:{ref:o.p?.id ?? o.extra?.id ?? o.ref}}));
  if (adapter) board.inspect(o); else { $('#inspBody').innerHTML = '<b>' + esc(o.title) + '</b>' + (o.at ? '<div class="at">' + esc(o.at) + '</div>' : '') + (o.info ? '<div>' + o.info + '</div>' : ''); $('#inspect').hidden = false; $('#hint').classList.add('off');
  }
  if (pt) flyTo(pt, camera.position.distanceTo(controls.target), camera.position.clone().sub(controls.target), 450); }
const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
function pick(ev) { const r = canvas.getBoundingClientRect(); nd.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(nd, camera);
  const hits = ray.intersectObjects(els.filter(o => o.obj.visible).map(o => o.obj), true);
  for (const h of hits) { let n = h.object; while (n && !n.userData.el) n = n.parent; if (n) { inspect(n.userData.el, h.point); return; } } closeInspect(); }

/* ================= render loop (draws only when something changed) ================= */
function resize() { if (!has3d) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; viewport.resize(); camera.aspect = w / h; camera.updateProjectionMatrix(); need = true; }
function lowerQuality() {
  lowQuality = true; renderer.shadowMap.enabled = false;
  const simplified = new Map();
  const simplify = material => {
    if (!material.isMeshStandardMaterial) return material;
    if (!simplified.has(material)) { const replacement = std('#ffffff', material); replacement.color.copy(material.color); simplified.set(material, replacement); material.dispose(); }
    return simplified.get(material);
  };
  scene.traverse(o => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(simplify) : simplify(o.material); });
  Object.keys(fx.leds).forEach(id => { fx.leds[id] = simplified.get(fx.leds[id]) || fx.leds[id]; });
  resize();
}
function frame(now) { frameId = requestAnimationFrame(frame);
  if (document.hidden || !visible) { viewport.sample(now, false); return; }
  if (viewport.sample(now, need)) lowerQuality();
  if (anims.length || Math.abs((manualFlip !== null ? +manualFlip : flipT) - flipV) > .001 || fx.levers.some(L => Math.abs((L.target || 0) - (L.v || 0)) > .001)) renderer.shadowMap.needsUpdate = true;
  for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i], k = Math.max(0, Math.min(1, (now - a.t0) / a.dur)); a.fn(k); need = true; if (k >= 1) { anims.splice(i, 1); if (a === camAnim) camAnim = null; a.done && a.done(); } }
  const ft = manualFlip !== null ? (manualFlip ? 1 : 0) : flipT;
  if (Math.abs(ft - flipV) > .001) { flipV += (ft - flipV) * (reduce ? 1 : .12); if (Math.abs(ft - flipV) < .002) flipV = ft; pivot.rotation.x = Math.PI * ease(flipV); pivot.position.y = -TH / 2 + Math.sin(Math.PI * flipV) * Math.max(10, BH * .55); need = true; }
  fx.levers.forEach(L => { const t = L.target || 0, v = L.v || 0; if (Math.abs(t - v) > .001) { L.v = v + (t - v) * (reduce ? 1 : .1); if (Math.abs(t - L.v) < .002) L.v = t; L.obj.userData.lever.rotation.z = 1.47 * L.v; need = true; } });
  const dt = now - hlT0; if (hlActive.length && dt < 4300 && !reduce) { const v = .1 + .2 * (0.5 + 0.5 * Math.sin(dt / 190)) * Math.max(0, 1 - dt / 4200); hlList.forEach(m => m.emissiveIntensity = v); need = true; }
  if (controls.update()) need = true;
  if (need) {
    need = false; board?.updateShadows(); renderer.render(scene, camera); placeLabels();
    if (!ready) {
      ready = true;
      canvas.dispatchEvent(new Event('cbm-ready'));
    }
  }
}
function settle() { if (has3d) renderer.shadowMap.needsUpdate = true; anims.splice(0).forEach(a => { a.fn(1); a.done && a.done(); }); camAnim = null; flipV = manualFlip !== null ? +manualFlip : flipT; pivot.rotation.x = Math.PI * flipV; pivot.position.y = -TH / 2;
  fx.levers.forEach(L => { L.v = L.target || 0; L.obj.userData.lever.rotation.z = 1.47 * L.v; }); els.forEach(o => { o.obj.position.y = o.obj.userData.by; }); need = true; }

/* ================= boot ================= */
if (!adapter) buildStrip();
if (has3d) {
  if (adapter) {
    makeMaterials();
    board = adapter.build(THREE, { ...CTX, ...BUILD, bNano, xUno, xLcd, xModule, bLed, bRes, bChip, bCap, bEcap, bBuzzer, bTo92, bTact, bTrimpot, bDiode, bPhoto, bLdr, bNtc, bRgbLed, bPiezo, bRelay, bDipSw });
    scene.add(board.scene);
    board.elements.forEach(reg);
    sceneC = board.bounds.getCenter(V(0, 0, 0));
    sceneR = board.bounds.getSize(V(0, 0, 0)).length() / 2;
    adapter.show(true);
  } else { buildScene(); makeThumbs(); }
  controls = new THREE.OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = .12; controls.screenSpacePanning = false;
  controls.minDistance = 6; controls.maxDistance = sceneR * 8; controls.maxPolarAngle = Math.PI; controls.zoomSpeed = .9; controls.target.copy(sceneC); camera.position.set(sceneC.x - sceneR, sceneR * 2, sceneC.z + sceneR * 2.4);
  if (adapter) {
    controls.minDistance = 12;
    controls.maxPolarAngle = Math.PI * .49;
    controls.screenSpacePanning = true;
  }
  controls.addEventListener('change', () => { need = true; });
  controls.addEventListener('start', () => { if (camAnim) { const i = anims.indexOf(camAnim); if (i >= 0) anims.splice(i, 1); camAnim = null; } if (!adapter) $('#hint').classList.add('off'); });
  onPick(canvas, signal, pick);
  resizeObserver = new ResizeObserver(() => {
    const aspect = camera.aspect;
    resize();
    if (adapter && Math.abs(aspect - camera.aspect) > .01) focusStep();
  });
  resizeObserver.observe(stage); resize();
  // test hooks, used by scripts/screenshot.js
  const manual = { get quality() { return lowQuality ? 'low' : 'high'; }, renderer, els, steps, applyStep, settle, camera, controls, flip: v => { manualFlip = v; settle(); }, render: () => { renderer.render(scene, camera); placeLabels(); } };
  if (adapter) {
    adapter.root.manual = manual;
    const invalidate = () => { need = true; };
    const first = adapter.bind({
      signal, invalidate, focusStep, closeInspect,
      select: index => applyStep(index, true),
      top: () => flyTo(controls.target.clone(), camera.position.distanceTo(controls.target), V(0,1,.02), 600),
      labels: value => { labelsOn = value; buildLabels(); invalidate(); },
    });
    applyStep(first, false); settle();
    frameId = requestAnimationFrame(frame);
    return () => {
      events.abort();
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      delete adapter.root.manual;
      hlActive.forEach(o => setHL(o, false));
      const materials = new Set(hlList);
      scene.traverse(o => {
        o.geometry?.dispose();
        o.shadow?.dispose();
        for (const m of [].concat(o.material || [])) materials.add(m);
      });
      for (const m of materials) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); }
      board.dispose();
      M.environment.dispose();
      renderer.dispose();
    };
  }
  window.__manual = manual;
} else if ($('#fallback')) {
  $('#fallback').hidden = false;
  $('#gl').hidden = true;
  $('#hint').textContent = 'Illustrated guide · same steps, no WebGL';
  $('#vFit').hidden = true;
  $('#vLab').hidden = true;
} else {
  $('#fail').style.display = 'flex';
  $('#hint').classList.add('off');
  if (ASBUILT) {
    document.body.classList.add('text-only');
    $('#fail').textContent = 'WebGL unavailable. Explore the board in text.';
  }
}

$('#prev').addEventListener('click', () => applyStep(cur - 1, true));
$('#next').addEventListener('click', () => applyStep(cur + 1, true));
document.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('summary')) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); applyStep(cur + (e.key === 'ArrowRight' ? 1 : -1), true); } });
$('#inspX').addEventListener('click', closeInspect);
if (options.catalogue) {
  $('#vTop').hidden = $('#vFlip').hidden = true;
  document.addEventListener('catalogue-side', event => {
    pinnedSolder = event.detail === 'solder';
    manualFlip = pinnedSolder ? true : null;
    updateView(); focusStep(); need = true;
  });
}
$('#vFit').addEventListener('click', focusStep);
$('#vTop').addEventListener('click', () => { manualFlip = false; updateView(); need = true; if (has3d) flyTo(controls.target.clone(), camera.position.distanceTo(controls.target), V(0, 1, .02), 600); });
$('#vFlip').addEventListener('click', e => { const now = manualFlip !== null ? manualFlip : !!steps[cur].flip; manualFlip = options.explicitSides ? true : !now; updateView(); need = true; });
$('#vLab').addEventListener('click', e => { labelsOn = !labelsOn; e.currentTarget.setAttribute('aria-pressed', String(labelsOn)); buildLabels(); need = true; });

let start = 0;
if (options.restoreStep !== false) try { const saved = Number(localStorage.getItem('cbm-step-' + PRJ.meta.id)); if (saved > 0 && saved < steps.length) start = saved; } catch (e) {}
applyStep(start, false);
setTimeout(() => $('#hint').classList.add('off'), 8000);
if (has3d) { settle(); requestAnimationFrame(frame); }
else canvas.dispatchEvent(new Event('cbm-ready'));
}
// Loading this file in the workbench registers the engine without claiming the page.
window.CBMEngine = { mount, createViewport, studioEnvironment, onPick };
if (typeof buildProject === 'function') mount();
})();
