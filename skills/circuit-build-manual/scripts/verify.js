#!/usr/bin/env node
'use strict';
const { readProject } = require('./load_project.js');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: node scripts/verify.js <project.json|trusted-project.js> [--map] [--nets] [--json]');
  process.exit(2);
}

function printReport(report) {
  const { errors, warnings, nets, summary, map } = report;
  if (args.includes('--json')) return console.log(JSON.stringify(report, null, 2));
  if (args.includes('--nets') && nets && !report.skipped.includes('connectivity')) {
    console.log('\nNets');
    for (const name of Object.keys(nets).sort()) console.log('  ' + name.padEnd(10) + nets[name].join('  '));
  }
  if (args.includes('--map') && map) console.log(map);
  if (summary) console.log(summary);
  for (const [label, items] of [
    ['WARNINGS', warnings],
    ['ERRORS', errors],
  ]) {
    if (items.length)
      console.log(
        '\n' +
          label +
          ' (' +
          items.length +
          ')\n  ' +
          items.map((e) => (e.path ? e.path + ' ' : '') + e.message).join('\n  '),
      );
  }
  if (!errors.length) console.log(report.status === 'estimated'
    ? '\nESTIMATED FROM PHOTOS · Electrical checks skipped.' : '\nALL CHECKS PASS');
}

try {
  const { report } = readProject(file);
  printReport(report);
  if (report.errors.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
