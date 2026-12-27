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
await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
console.log('Ready',await page.evaluate(()=>[q.meet.name,q.race.leg.total,q.ctx.traffic.cars.length]))
}
await startRide()
// Start from zero and let the actual bike, stunts, traffic and dispatch run.
const ride=await page.evaluate(()=>{
 const {G,ctx,keys,wanted:w}=q
 const step=dt=>{ctx.time+=dt;for(const f of scoot.features)f.step?.(dt,ctx)}
 let ten,alert,arrival,dispatchHeat,warning
 keys.ShiftLeft=keys.ArrowLeft=true
 for(let i=0;i<720&&G.mode==='ride';i++){
  q.frame(1/30,step,true)
  if(!ten&&G.elapsed>=10)ten=w.heat
  if(!warning&&w.heat>=32&&w.heat<40){q.hud();warning=document.getElementById('heatHint').textContent}
  if(!alert&&w.active){alert=G.elapsed;dispatchHeat=w.heat}
  if(q.cops.length){arrival=G.elapsed;break}
 }
 delete keys.ShiftLeft;delete keys.ArrowLeft
 return {ten,alert,arrival,dispatchHeat,warning,level:w.level,heat:w.heat}
})
console.log('Donuts and dispatch',ride)
assert(ride.ten>28&&ride.ten<40)
assert.match(ride.warning,/Patrol at 40%/)
assert(ride.dispatchHeat>=40&&ride.dispatchHeat<41)
assert(ride.alert>10&&ride.alert<16&&ride.arrival>ride.alert)
assert.equal(ride.level,1)
const pursuit=await page.evaluate(()=>{
 const {G,player:p,police,cops,air,wanted:w}=q,dt=1/120
 q.clearCops();police.reset()
 G.started=true
 const run=s=>{for(let n=0;n<Math.round(120*s);n++){
  G.clock+=dt;G.elapsed+=dt;police.step(dt)
 }}
 const state=()=>{
  q.hud()
  return {heat:w.heat,level:w.level,units:cops.length,air:air.on,returning:q.returning.length,
   search:w.searching,timer:w.hiddenTime,phase:document.querySelector('#risk').dataset.phase,
   escapes:G.escapes,engaged:w.engaged}
 }
 // Provide four real units on the starting street and call in air support.
 function lineUp(){
  q.clearCops()
  q.place(start,false)
  const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw)
  for(const [a,l] of [[-12,-3],[-19,-3],[-13,3],[11,0]]){
   const x=p.x+a*fx-l*fz,z=p.z+a*fz+l*fx
   const u=police.car.fresh(q.actor('cop',G.nextPatrol++))
   Object.assign(u,{x,z,yaw:p.yaw+(a>0?Math.PI:0),v:0,y:q.ground(x,z),age:4,slot:cops.length,seen:true,
    job:'tail',t:0,rest:1,flank:0,repath:0,path:[],searchAt:0})
   cops.push(u);q.showActor(u)
  }
 }
 lineUp()
 police.startGetaway();run(.1)
 const full=state()
 // Move to another street beyond sight. Patrols and the spotlight have
 // only the last report to go on while the real search runs.
 const hidden=q.roads.filter(s=>s.main&&!s.fw&&!s.bridge&&s.r>4&&s.l>22&&q.dist(s,p)>440&&q.dist(s,p)<540)
  .map(s=>q.on(s,s.l*.5)).find(b=>q.ctx.world.free(b.x,b.z,b.y))
 if(!hidden)throw Error('No second street')
 const memory=q.lastSeen
 q.place(hidden,false);run(7)
 const partial=state(),blind=memory===q.lastSeen
 // Repeat the same four-car lineup for the sight poll. Searching units
 // can independently crash or leave camera range in live traffic.
 lineUp()
 run(.125)
 const found=state()
 q.place(hidden,false);run(11)
 const clear=state()
 return {full,partial,blind,found,clear}
})
console.log('Broken contact, recontact, escape',pursuit)
const {full,partial,blind,found,clear}=pursuit
assert(full.level===5&&full.air&&full.units===4)
assert(blind&&partial.search&&partial.phase==='search'&&partial.heat>60&&partial.heat<70)
assert(found.engaged&&!found.search&&Math.abs(found.heat-partial.heat)<1)
assert(found.level===2&&found.units===3&&!found.air&&found.returning===1)
assert(!clear.engaged&&clear.units===0&&clear.escapes===1&&clear.heat<20)
// A single stationary traffic queue should stop generating heat even
// at low frame rates. Count the first real obstruction, then let it cool.
const queues=await page.evaluate(()=>{
 const {G,player:p,ctx,police,wanted}=q
 // A collision in the donut run can leave the crash timer frozen during
 // these manual steps. Start the queue test with an upright, active rider.
 q.clearCops();q.crash.reset();q.place(start,false)
 G.started=true
 const cars=ctx.traffic.cars,prior=cars.splice(0)
 for(const d of [2,7,12])cars.push({x:p.x,y:p.y,z:p.z-d,yaw:0,speed:0,who:2})
 const rows=[]
 for(const hz of [20,60]){
  police.reset();G.blockTime=0
  let peak=0
  for(let i=0;i<hz*16;i++){
   for(let j=0;j<120/hz;j++){
    G.elapsed+=1/120;police.step(1/120)
   }
   q.update(1/hz)
   peak=Math.max(peak,wanted.heat)
  }
  rows.push({hz,peak,end:wanted.heat,blocked:G.blockTime})
 }
 cars.splice(0,cars.length,...prior)
 return rows
})
console.log('Stationary traffic',queues)
for(const row of queues)assert(row.blocked>13&&row.peak>7&&row.peak<9&&row.end===0)
assert(Math.abs(queues[0].peak-queues[1].peak)<.05)
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
