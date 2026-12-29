const {chromium}=require('playwright-core');
const fs=require('fs'),path=require('path');
(async()=>{
const phase=process.argv[2]||'after', out=path.resolve(process.env.EVIDENCE_DIR || 'shots/components-3d',phase);fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:process.env.HARDWARE==='1'?['--allow-file-access-from-files']:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files']});
const perf=[];
const perfOnly=process.env.PERF_ONLY==='1';
for(const width of [1440,390])for(const theme of (process.env.COMPACT==='1'?['dark']:['light','dark'])){
const page=await browser.newPage({viewport:{width,height:900},colorScheme:theme,reducedMotion:'reduce'});
page.setDefaultTimeout(90000);
for(const kind of (perfOnly ? ['555'] : ['555','zoo'])){
await page.goto('file://'+path.resolve('.work/components-'+kind+(perfOnly && phase==='before' ? '-before' : '')+'/preview.html')+(process.env.QUALITY ? '?quality='+process.env.QUALITY : ''));await page.waitForFunction(()=>window.__manual);await page.waitForTimeout(200);
const capture=async(name)=>{if(perfOnly)return;await page.evaluate(()=>{const m=__manual;m.settle();for(let i=0;i<60;i++)m.controls.update();m.render();});await page.locator('#gl').screenshot({path:path.join(out,`${width}-${theme}-${name}.png`)});};
if(kind==='555'){
for(const step of [1,5,12,17]){await page.evaluate(s=>__manual.applyStep(s,false),step);await capture('555-step-'+step);}
await page.evaluate(()=>__manual.flip(true));await capture('555-solder');
perf.push({width,theme,...await page.evaluate(async()=>{const m=__manual;m.applyStep(17,false);m.flip(false);m.settle();for(let i=0;i<10;i++)m.render();const times=[];for(let i=0;i<30;i++){const t=performance.now();m.render();m.renderer.getContext().finish();times.push(performance.now()-t);}times.sort((a,b)=>a-b);const frames=[];let previous=performance.now();for(let i=0;i<60;i++){await new Promise(requestAnimationFrame);m.camera.position.x+=.025;m.render();const now=performance.now();frames.push(now-previous);previous=now;}frames.sort((a,b)=>a-b);const gl=m.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');return {quality:m.quality,device:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable',rafMedianMs:frames[30],rafP95Ms:frames[57],calls:m.renderer.info.render.calls,triangles:m.renderer.info.render.triangles,medianMs:times[15],p95Ms:times[28]};})});
}else{
const ids=await page.evaluate(()=>__manual.els.filter(o=>o.kind==='part'||o.extra?.type==='batteryclip').map(o=>o.p?.id||o.extra.id));
for(const id of ids){await page.evaluate(id=>{const m=__manual;m.applyStep(0,false);m.settle();const o=m.els.find(o=>(o.p?.id||o.extra?.id)===id),box=new THREE.Box3().setFromObject(o.obj),c=box.getCenter(new THREE.Vector3()),r=box.getSize(new THREE.Vector3()).length()/2; m.controls.target.copy(c);m.camera.position.copy(c).add(new THREE.Vector3(.6,.9,1).normalize().multiplyScalar(r/Math.sin(THREE.MathUtils.degToRad(16))*1.3));m.controls.update();},id);await capture('zoo-'+id);}
}
}
if(!perfOnly){await page.goto(`http://localhost:4321/?theme=${theme}`);await page.waitForTimeout(400);
for(const y of [0,180,360,540]){await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(100);await page.locator('.board-stage').screenshot({path:path.join(out,`${width}-${theme}-hero-${y}.png`)});}
for(let i=0;i<4;i++)await page.locator('.step-frame').nth(i).screenshot({path:path.join(out,`${width}-${theme}-manual-${i}.png`)});
}
await page.close();
}
fs.writeFileSync(path.join(out,process.env.HARDWARE==='1'?'hardware-performance.json':'performance.json'),JSON.stringify({renderer:'Chrome; see device per sample. 30 submission samples and 60 orbit frame intervals; not a physical-phone test',samples:perf},null,2));await browser.close();
})();
