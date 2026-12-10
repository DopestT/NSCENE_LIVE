// Browser test for Director Mode. See docs/director-mode.md.
const {chromium,webkit,devices}=require('playwright');
const server=require('./director-server');
const URL='http://localhost:4173/director';
const cams=['vocalist','guitarist','bassist','drummer'];
const state=p=>p.evaluate(()=>{const a=document.querySelector('audio');const v=[...document.querySelectorAll('video[data-camera]')];
  return {t:a.currentTime,paused:a.paused,shown:v.filter(x=>x.style.opacity==='1').map(x=>x.dataset.camera),
  drift:Math.max(...v.map(x=>Math.abs(x.currentTime-a.currentTime))),vp:v.map(x=>x.paused),events:window.__ev||[]}});
const btn=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
const cam=(p,c)=>btn(p,`Switch to ${c} camera`);
async function run(name,type,opts){
  const out={name,fail:[]}; const ok=(c,m)=>{if(!c)out.fail.push(m)};
  const b=await type.launch(); const ctx=await b.newContext(opts); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(()=>[...document.querySelectorAll('video[data-camera],audio')].every(m=>m.readyState>=3),null,{timeout:20000}).catch(()=>out.fail.push('media not ready'));
  await btn(p,'RECORD MY CUT'); await p.waitForTimeout(1500);
  await p.evaluate(()=>{const a=document.querySelector('audio');window.__ev=[];['pause','seeking','waiting','stalled','emptied','ratechange'].forEach(e=>a.addEventListener(e,()=>__ev.push(e)))});
  const s0=await state(p), w0=Date.now(); const picked=[]; let maxDrift=0;
  for(const c of ['guitarist','drummer','bassist','vocalist','drummer','guitarist']){
    await cam(p,c); picked.push([(await state(p)).t,c]); await p.waitForTimeout(1200);
    const s=await state(p); maxDrift=Math.max(maxDrift,s.drift); ok(s.shown.join()===c,`shown ${s.shown} != ${c}`); ok(s.vp.every(x=>!x),'a video paused');
  }
  const s1=await state(p), wall=(Date.now()-w0)/1000;
  out.recordDriftMs=Math.round(maxDrift*1000); out.audioAdvance=+(s1.t-s0.t).toFixed(2); out.wall=+wall.toFixed(2); out.audioEvents=s1.events;
  ok(s1.events.length===0,'master audio interrupted'); ok(Math.abs(out.audioAdvance-wall)<0.3,'audio clock off wall time'); ok(maxDrift<0.25,'drift while recording');
  await btn(p,'FINISH CUT'); await btn(p,'SAVE');
  // An unsaved second cut must not be replaceable by opening a saved one.
  await btn(p,'RECORD AGAIN'); await p.waitForTimeout(700); await btn(p,'FINISH CUT');
  ok(await p.getByRole('button',{name:'PLAY CUT',exact:true}).isDisabled(),'unsaved cut could be overwritten');
  await btn(p,'DISCARD');
  const take=await p.evaluate(()=>JSON.parse(localStorage.getItem('nscene.director.v1:guest'))[0]);
  out.events=take.events.map(e=>`${e.atMs}:${e.camera}`);
  ok(take.events.length===7,'expected 7 events');
  await p.reload(); await p.waitForTimeout(1500);
  ok(await p.getByText(/Cut 1 .* 6 switches/).count()===1,'saved cut missing after reload');
  await btn(p,'PLAY CUT'); ok(await p.getByRole('button',{name:'Switch to drummer camera',exact:true}).isDisabled(),'camera editable in replay'); let mism=0,n=0,rd=0; 
  for(;;){await p.waitForTimeout(250); const s=await state(p); if(s.paused&&n>3)break; if(++n>80){out.fail.push('replay never stopped');break}
    if(s.t<1)continue; rd=Math.max(rd,s.drift); const ms=s.t*1000; let exp; for(const e of take.events) if(e.atMs<=ms) exp=e.camera;
    if(!take.events.some(e=>Math.abs(e.atMs-ms)<150) && ms<take.durationMs-150 && s.shown.join()!==exp) mism++;}
  const end=await state(p); out.replayDriftMs=Math.round(rd*1000); out.replayMismatch=mism; out.replaySamples=n; out.stopErrorMs=Math.round(end.t*1000-take.durationMs);
  ok(mism===0,'replay camera mismatch'); ok(rd<0.25,'drift in replay'); ok(Math.abs(out.stopErrorMs)<300,'stop point');
  await p.getByLabel('Seek').fill('2000'); await p.waitForTimeout(600); const k=await state(p); out.seekDriftMs=Math.round(k.drift*1000); ok(Math.abs(k.t-2)<0.2&&k.drift<0.1,'seek sync');
  const lay=await p.evaluate(()=>{const bs=[...document.querySelectorAll('[aria-label^="Switch to"]')].map(e=>e.getBoundingClientRect());
    return {overflow:document.documentElement.scrollWidth-innerWidth,minH:Math.min(...bs.map(r=>r.height)),minW:Math.round(Math.min(...bs.map(r=>r.width))),right:Math.max(...bs.map(r=>r.right)),w:innerWidth,bottom:Math.max(...bs.map(r=>r.bottom)),h:innerHeight,
    clipped:[...document.querySelectorAll('[aria-label^="Switch to"] div')].some(e=>e.scrollWidth>e.clientWidth+1)}});
  out.layout=lay; ok(lay.overflow<=0&&lay.right<=lay.w,'horizontal overflow'); ok(lay.minH>=44,'tap target'); ok(!lay.clipped,'camera label clipped');
  await p.screenshot({path:`${process.env.SHOTS||require('os').tmpdir()}/${name}.png`});
  await btn(p,'EXIT REPLAY'); await btn(p,'DELETE'); ok(await p.getByText('Nothing saved yet',{exact:false}).count()===1,'delete');
  await p.getByLabel('Open live').click({timeout:5000}); ok(new globalThis.URL(p.url()).pathname==='/live','nav back to live');
  await p.getByLabel('Open director').click(); ok(new globalThis.URL(p.url()).pathname==='/director','nav to director');
  ok(errs.length===0,'page errors: '+errs.join('|'));
  await b.close(); if(out.fail.length)process.exitCode=1; console.log(JSON.stringify(out));
}
(async()=>{
  await new Promise(done=>server.listen(4173,done));
  const all=[['chromium-desktop',chromium,{viewport:{width:1280,height:800}}],['chromium-pixel7',chromium,devices['Pixel 7']],
    ['webkit-iphone13',webkit,devices['iPhone 13']],['webkit-320',webkit,{viewport:{width:320,height:568},hasTouch:true}],
    ['webkit-landscape',webkit,devices['iPhone 13 landscape']]];
  for(const a of all) await run(...a).catch(e=>{process.exitCode=1;console.log(a[0],'ERROR',e.message)});
  server.close();
})();
