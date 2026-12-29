'use strict';

// Assemble trusted assets around a project already resolved by the checker.
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
const A = path.join(__dirname, '..', 'assets');

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const inlineJs = s => s.replace(/<\/script/gi, '<\\/script');
const shell = fs.readFileSync(path.join(A, 'shell.html'), 'utf8');
const helpers = fs.readFileSync(path.join(A, 'helpers.js'), 'utf8'), engine = fs.readFileSync(path.join(A, 'engine.js'), 'utf8');
const three = fs.readFileSync(path.join(A, 'vendor', 'three.min.js'), 'utf8'), orbit = fs.readFileSync(path.join(A, 'vendor', 'OrbitControls.js'), 'utf8');
const CDN = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>';
const INLINE = '<script>\n' + inlineJs(three) + '\n</script>\n<script>\n' + inlineJs(orbit) + '\n</script>';
const LOCAL = ['three.min.js', 'OrbitControls.js'].map(name =>
  '<script src="' + pathToFileURL(path.join(A, 'vendor', name)).href + '"></script>').join('\n');
function page(P, { threeTag = INLINE, source, template = shell } = {}) {
  const m = P.meta || {};
  const theme = m.theme ? '\n:root{' + Object.keys(m.theme).map(k => '--' + k + ':' + m.theme[k]).join(';') + '}\n' : '';
  const project = source ?? ('function buildProject() { return ' + JSON.stringify(P).replace(/</g, '\\u003c') + '; }');
  const slots = { TITLE: esc(m.title), DESCRIPTION: esc(m.description || m.title),
    BRAND: esc(m.brand || m.title), SUB: esc(m.sub || ''), THEME: theme, THREE: threeTag,
    HELPERS: inlineJs(helpers), PROJECT: inlineJs(project), ENGINE: inlineJs(engine) };
  return template.replace(/\{\{(TITLE|DESCRIPTION|BRAND|SUB|THEME|THREE)\}\}|\/\*(HELPERS|PROJECT|ENGINE)\*\//g,
    (_, token, block) => slots[token || block]);
}

function manualHTML(project) {
  return page(project).replace(/<link[^>]*fonts\.g[^>]*>\n?/g, '');
}

module.exports = { manualHTML, page, CDN, INLINE, LOCAL };
