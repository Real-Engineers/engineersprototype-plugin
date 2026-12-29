#!/usr/bin/env node
/* Renders the built manual in headless Chrome so you can look at it before handing it over.
   Usage: node scripts/screenshot.js <dist/preview.html> [--steps 0,2,5 | --steps all] [--size 390x800] [--out shots]
                                     [--dark] [--stage] [--flip] [--sheet] [--smoke]
     --steps   which steps to capture (default: 0 and the last). "all" captures every step.
     --size    viewport. 390x800 is a phone; 1280x760 is a desktop. Check both.
     --stage   crop each shot to the 3D stage only
     --flip    show the underside on every captured step (toggle of the Flip button)
     --sheet   also write sheet.jpg, one contact sheet of all the captures (cheap to look at in one go)
     --smoke   click Next through every step with real clicks, tap the middle of the stage, and report console errors
     --min-thumbnails N   require N distinct part images during the smoke test
   Needs Playwright (npm i playwright, or playwright-core plus a Chrome). Set CHROME=/path/to/chrome to choose the browser.
   WebGL runs on SwiftShader (software), so it works on machines with no GPU. */
const fs = require('fs'), path = require('path');
function need(names) { for (const n of names) { try { return require(n); } catch (e) {} } return null; }
let groot = ''; try { groot = require('child_process').execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) {}
const pw = need(['playwright', 'playwright-core', '/opt/npm-tools/node_modules/playwright', path.join(groot, 'playwright'), path.join(groot, 'playwright-core')]);
if (!pw) { console.error('Playwright not found. Run: npm i playwright   (then: npx playwright install chromium)'); process.exit(2); }
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }, has = k => args.includes(k);
const valued = ['--steps', '--size', '--out', '--min-thumbnails'];
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && valued.includes(args[i - 1])));
if (!file) { console.error('Usage: node scripts/screenshot.js <dist/preview.html> [--steps 0,2,5|all] [--size 390x800] [--out shots] [--dark] [--stage] [--flip] [--sheet] [--smoke]'); process.exit(2); }
const [W, H] = opt('--size', '390x800').split('x').map(Number), out = opt('--out', path.join(path.dirname(path.resolve(file)), '..', 'shots'));
const chromePath = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));

(async () => {
  const launch = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'] };
  if (chromePath) launch.executablePath = chromePath;
  const browser = await pw.chromium.launch(launch);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: has('--dark') ? 'dark' : 'light' });
  const errs = []; page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGE ERROR: ' + e.message));
  await page.goto(require('url').pathToFileURL(file).href); await page.waitForTimeout(1500);
  const ok = await page.evaluate(() => !!window.__manual);
  if (!ok) { console.log('The 3D scene did not start.\n' + (errs.join('\n') || 'No console errors were captured; check that WebGL is available.')); await browser.close(); process.exit(1); }
  const total = await page.evaluate(() => window.__manual.steps.length);
  const sArg = opt('--steps', '0,' + (total - 1)), list = sArg === 'all' ? Array.from({ length: total }, (_, i) => i) : sArg.split(',').map(Number).filter(n => n >= 0 && n < total);
  fs.mkdirSync(out, { recursive: true });
  const tag = (has('--dark') ? 'dark-' : '') + W + 'x' + H, files = [];
  const clip = has('--stage') ? await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) : undefined;
  for (const s of list) {
    await page.evaluate(([s, flip]) => { const m = window.__manual; m.applyStep(s, false); if (flip) m.flip(true); m.settle(); for (let i = 0; i < 60; i++) m.controls.update(); m.render(); }, [s, has('--flip')]);
    await page.waitForTimeout(200);
    await page.evaluate(() => { const m = window.__manual; m.settle(); for (let i = 0; i < 60; i++) m.controls.update(); m.render(); const h = document.querySelector('#hint'); if (h) h.style.display = 'none'; });
    await page.waitForTimeout(120);
    const f = path.join(out, tag + '-step' + String(s).padStart(2, '0') + (has('--flip') ? '-flip' : '') + '.jpg');
    await page.screenshot({ path: f, type: 'jpeg', quality: 82, clip }); files.push(f);
  }
  console.log('captured ' + files.length + ' step(s) to ' + out);
  if (has('--smoke')) {
    if (has('--min-thumbnails')) {
      const count = await page.evaluate(() => {
        const m = window.__manual, images = new Set();
        for (let i = 1; i < m.steps.length; i++) {
          m.applyStep(i, false);
          document.querySelectorAll('.pc img').forEach(img => images.add(img.src));
        }
        return images.size;
      });
      if (count < Number(opt('--min-thumbnails'))) errs.push('missing or repeated thumbnails, found ' + count);
    }
    await page.evaluate(() => window.__manual.applyStep(0, false)); let clicks = 0;
    for (let i = 0; i < total - 1; i++) { await page.click('#next'); clicks++; await page.waitForTimeout(120); }
    const last = await page.evaluate(() => document.querySelector('#strip button[aria-current="step"]').textContent);
    await page.waitForTimeout(1200);
    const box = await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.mouse.click(box[0], box[1]); await page.waitForTimeout(700);
    const insp = await page.evaluate(() => { const e = document.querySelector('#inspect'); return e.hidden ? null : document.querySelector('#inspBody').innerText.split('\n')[0]; });
    await page.click('#strip button:nth-child(2)'); await page.waitForTimeout(200);
    const jumped = await page.evaluate(() => document.querySelector('#strip button[aria-current="step"]').textContent);
    console.log('smoke: ' + clicks + ' Next clicks reached step ' + last + '; tapping the stage centre ' + (insp ? 'opened "' + insp + '"' : 'hit nothing (not an error if the centre is empty)') + '; step strip jump went to step ' + jumped);
    if (String(last) !== String(total - 1) || String(jumped) !== '1') errs.push('navigation did not land where expected');
  }
  if (has('--sheet') && files.length) {
    const cols = Math.min(files.length, W > 600 ? 2 : 4), imgs = files.map(f => '<figure><img src="data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64') + '"><figcaption>' + path.basename(f, '.jpg') + '</figcaption></figure>').join('');
    const sheet = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await sheet.setContent('<style>body{margin:0;background:#fff;font:13px system-ui}div{display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:6px;padding:6px}figure{margin:0}img{width:100%;display:block;border:1px solid #ccc}figcaption{padding:2px 4px;color:#333}</style><div>' + imgs + '</div>');
    const f = path.join(out, tag + '-sheet.jpg'); await sheet.screenshot({ path: f, type: 'jpeg', quality: 80, fullPage: true }); console.log('contact sheet: ' + f);
  }
  const info = await page.evaluate(() => { const i = window.__manual.renderer.info; return { drawCalls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures }; });
  console.log('renderer: ' + JSON.stringify(info));
  console.log(errs.length ? 'CONSOLE ERRORS\n  ' + errs.join('\n  ') : 'no console errors');
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
