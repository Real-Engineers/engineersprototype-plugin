/* Loads a project file in Node without a browser: gives it the CM helpers and calls buildProject(). */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const CM = require(path.join(__dirname, '..', 'assets', 'helpers.js'));

function loadProject(file) {
  if (path.extname(file) !== '.js')
    throw new Error('Only trusted local .js projects may run in the legacy loader.');
  const src = fs.readFileSync(file, 'utf8');
  const ctx = { CM, console, Math, JSON };
  ctx.globalThis = ctx;
  ctx.window = undefined;
  vm.createContext(ctx);
  vm.runInContext(
    src + '\n;globalThis.__project = (typeof buildProject === "function") ? buildProject() : null;',
    ctx,
    { filename: file },
  );
  if (!ctx.__project)
    throw new Error(file + ' must define a global function buildProject() that returns the project object');
  return ctx.__project;
}

// CLI only. A service must call checkJSON directly, never dispatch by user filename.
function readProject(file) {
  const { checkResolved, checkJSON } = require('./project.js');
  if (path.extname(file) === '.json') return checkJSON(fs.readFileSync(file, 'utf8'));
  const project = loadProject(file);
  return { project, report: checkResolved(project) };
}
module.exports = { loadProject, readProject, CM };
