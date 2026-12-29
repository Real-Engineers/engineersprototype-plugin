const { chromium } = require('playwright-core');
const fs = require('node:fs'), path = require('node:path');
(async () => {
  const browser = await chromium.launch({channel:'chrome', args:['--allow-file-access-from-files']});
  for (const phase of ['before','after']) for (const width of [390,1440]) {
    const page = await browser.newPage({viewport:{width,height:900},colorScheme:'dark',reducedMotion:'reduce'});
    for (const kind of ['555','zoo']) {
      await page.goto('file://' + path.resolve(`.work/components-${kind}${phase==='before'?'-before':''}/preview.html`) + '?quality=high');
      await page.waitForFunction(()=>window.__manual);
      await page.evaluate(kind=>{
        const m=__manual; m.applyStep(kind==='555'?17:0,false); m.flip(true); m.settle();
        if(kind==='zoo') {
          m.controls.target.set(3,-.3,3);
          m.camera.position.set(7,-8,9);
        }
        for(let i=0;i<60;i++)m.controls.update();m.render();
      },kind);
      const dir = `shots/part-components/${phase}`;
      fs.mkdirSync(dir, { recursive: true });
      await page.locator('#gl').screenshot({path:`${dir}/${width}-dark-${kind==='555'?'555-solder':'zoo-pads-holes'}.png`});
    }
    await page.close();
  }
  await browser.close();
})();
