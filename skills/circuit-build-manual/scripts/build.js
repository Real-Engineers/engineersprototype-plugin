#!/usr/bin/env node
/* Builds the manual page from a project file.
   Usage: node scripts/build.js <project.json|trusted-project.js> [--out <dir>] [--shell <shell.html>] [--inline-three]
   Writes:
     <out>/index.html    the page to publish or hand over (loads three.js r128 from public CDNs)
     <out>/preview.html  the same page pointed at the three.js copy bundled with this skill, for offline checks and screenshots
   --inline-three puts three.js inside index.html too (about 630 KB larger, works with no network at all). */
const fs = require('fs'), path = require('path');
const { readProject } = require('./load_project.js');
const { page, CDN, INLINE, LOCAL } = require('./manual.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--out', '--shell'].includes(args[i - 1])));
if (!file) { console.error('Usage: node scripts/build.js <project.json|trusted-project.js> [--out dist] [--shell shell.html] [--inline-three]'); process.exit(2); }
const out = opt('--out', path.join(path.dirname(path.resolve(file)), 'dist'));
const { project: P, report } = readProject(file);
if (!report.canPreview) {
  for (const e of report.errors) console.error(e.code, e.path || '', e.message);
  process.exit(1);
}
const template = opt('--shell') ? fs.readFileSync(opt('--shell'), 'utf8') : undefined;
const source = path.extname(file) === '.json' ? undefined : fs.readFileSync(file, 'utf8');
fs.mkdirSync(out, { recursive: true });
const index = page(P, { source, template, threeTag: args.includes('--inline-three') ? INLINE : CDN });
fs.writeFileSync(path.join(out, 'index.html'), index);
fs.writeFileSync(path.join(out, 'preview.html'), page(P, { source, template, threeTag: LOCAL }).replace(/<link[^>]*fonts\.g[^>]*>\n?/g, ''));
console.log('built ' + path.join(out, 'index.html') + ' (' + Math.round(index.length / 1024) + ' KB) and preview.html');
