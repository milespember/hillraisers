// Run against a local production build with GAME_URL and CHROME_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
;(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const page=await browser.newPage({viewport:{width:1280,height:760}}),errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,300))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const startRide=async()=>{
await page.goto(base+'#inspect',{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
await page.keyboard.press('Enter');await page.waitForTimeout(600);await page.keyboard.press('Escape');await page.waitForTimeout(450);await page.keyboard.press('g');await page.waitForTimeout(500)
await page.evaluate(()=>{window.seed=n=>{Math.random=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)};seed(4224)})
await page.keyboard.press('Enter');await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending,null,{timeout:30000})
await page.evaluate(()=>{scoot.freeze=true})
console.log('Ready',await page.evaluate(()=>[q.meet.name,q.race.leg.total,q.ctx.traffic.cars.length]))
}
await startRide()
// Record the actual world transforms sent to Three, not just AI positions.
// Drive past 120 Hz, fluctuate around 60 Hz and drop to 20-30 Hz in one run.
const results=await page.evaluate(()=>{
 const {squad,G,ctx}=q
 const last=[],all=[],flashes=[]
 // Check the presentation pose against the last two simulation samples,
 // including frames where the browser draws twice between ticks.
 let previous,current,poseError=0
 const angles=a=>a.motor.parts.flatMap(o=>[o.rotation.x,o.rotation.y,o.rotation.z])
 const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n))
 const step=dt=>{
  previous=current
  current=squad.map(angles)
  ctx.time+=dt
  for(const f of scoot.features)f.step?.(dt,ctx)
 }
 for(const [rate,frames,pattern] of [['60',108,[1/60]],['variable',105,[.013,.019,.015,.022,.012,.018]],['144',168,[1/144]],['low',40,[.05,.032,.033,.043]],['90',65,[1/90]]]){
  const ratios=[]
  let worstLag=0,stuck=0,jumps=0
  for(let i=0;i<frames;i++){
   q.keys.ArrowUp=q.player.v<15
   q.frame(pattern[i%pattern.length],step,true)
   const t=G.elapsed-ctx.lag
   for(const a of squad){
    const r=a.root.position,p=last[a.id]
    if(previous&&a.root.visible){
     const now=current[a.id],was=previous[a.id]
     angles(a).forEach((v,k)=>{
      const expected=now[k]-wrap(now[k]-was[k])*ctx.lag*120
      poseError=Math.max(poseError,Math.abs(wrap(v-expected)))
     })
    }
    if(p&&a.root.visible!==p.visible)flashes.push([a.id,t])
    if(p&&p.visible&&a.root.visible&&a.v>5&&p.v>5&&Math.abs(a.v-p.v)<1.3&&t>p.t&&Math.abs(a.contactSide)<.1){
     const moved=Math.hypot(r.x-p.x,r.z-p.z),expected=(a.v+p.v)*.5*(t-p.t)
     const ratio=moved/expected
     ratios.push(ratio)
     if(ratio<.35)stuck++
     if(ratio>1.65)jumps++
     worstLag=Math.max(worstLag,Math.hypot(a.x-r.x,a.z-r.z)-ctx.lag*a.v)
    }
    last[a.id]={x:r.x,z:r.z,t,v:a.v,visible:a.root.visible}
   }
  }
  ratios.sort((a,b)=>a-b)
  const quantile=f=>+ratios[Math.floor(ratios.length*f)]?.toFixed(3)
  all.push({rate,n:ratios.length,stuck,jumps,p05:quantile(.05),p95:quantile(.95),worstLag:+worstLag.toFixed(4)})
 }
 return {all,flashes,poseError,elapsed:G.elapsed,trip:q.player.trip}
})
console.table(results.all)
console.log('Visibility changes',results.flashes,'max joint error',results.poseError,'distance',results.trip)
assert(results.poseError<1e-6)
assert(results.trip>50)
assert.deepEqual(errors,[])
assert.deepEqual(results.flashes,[])
for(const r of results.all){
 assert(r.n>50&&r.p05>.88&&r.p95<1.12,r.rate+' Hz: irregular rider motion')
 assert.equal(r.stuck+r.jumps,0,r.rate+' Hz: crew skipped or repeated frames')
 assert(r.worstLag<.025,r.rate+' Hz: rider drawn too far behind simulation')
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
