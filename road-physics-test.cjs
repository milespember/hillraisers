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
await page.keyboard.press('Enter');await page.waitForTimeout(650);await page.keyboard.press('Escape');await page.waitForTimeout(450);await page.keyboard.press('w')
await page.locator('#startList button').filter({hasText:'Ocean Beach'}).click()
await page.keyboard.press('Enter')
await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending&&q.ctx.world.settled(q.player.x,q.player.z,60),null,{timeout:60000})
await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
}
await startRide()
await page.evaluate(()=>{
 const {G,player:p}=q
 window.initRide=(spot,view=0,v=0)=>{
   q.crash.reset();G.view=view;G.started=true;G.clock=G.elapsed=0;G.keys={};G.collisionTime=0;q.place(spot,false);p.v=v;q.draw()
 }
 window.go=(n,dt=1/60)=>{for(let i=0;i<n;i++)q.frame(dt,()=>{},true)}
 window.gap=(root,skip=null)=>{
  const V=scoot.THREE.Vector3,v=new V()
  let gap=Infinity
  root.updateWorldMatrix(true,true)
  root.traverseVisible(m=>{
   if(!m.isMesh)return
   for(let a=m;a;a=a.parent)if(a===skip)return
   const b=m.geometry.attributes.position
   for(let i=0;i<b.count;i++){
    v.fromBufferAttribute(b,i).applyMatrix4(m.matrixWorld)
    if(v.y>p.y+.65)continue
    const d=v.y-q.ground(v.x,v.z)
    gap=Math.min(gap,d)
   }
  })
  return gap
 }
})
const loadStart=async i=>{
 await page.evaluate(i=>{q.crash.reset();q.G.started=false;q.G.keys={};q.place(q.starts[i][1]);scoot.freeze=false},i)
 await page.waitForFunction(()=>!q.pending&&q.ctx.world.settled(q.player.x,q.player.z,60),null,{timeout:45000})
 await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
}
// Keep the road geometry and remove variable cars for the launch. Restore
// moving bodies immediately afterwards for the traffic and railing tests.
const jump=await page.evaluate(()=>{
 const {player:p,G,ctx}=q,solids=ctx.world.moving
 ctx.world.moving=new Set()
 try{
  initRide(start);q.keys.KeyW=true
  for(let i=0;i<380&&!G.downed&&!p.touch;i++)go(1)
  return {air:p.touch?.seconds,metres:p.touch?.distance,clean:p.touch?.clean,grounded:!p.air&&!G.downed}
 }finally{ctx.world.moving=solids}
})
console.log('Ocean Beach',jump)
assert(jump.clean&&jump.grounded&&jump.air>1&&jump.metres>20)
const impacts=await page.evaluate(()=>{
 const {G,player:p,ctx}=q
 const strike=(speed,grace)=>{
  initRide(start);G.collisionTime=grace
  const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
  const car={x:p.x-f*1.96,z:p.z-g*1.96,r:.95,kind:'car',y:p.y,ref:{speed,yaw:Math.PI-p.yaw}}
  ctx.world.moving.add(car)
  for(let i=0;i<5&&!G.downed;i++){
   car.x+=f*speed/120;car.z+=g*speed/120
   q.step(1/120)
  }
  ctx.world.moving.delete(car)
  return G.downed?G.downed.x*f+G.downed.z*g:0
 }
 return [strike(2,0),strike(16,.4),strike(16,0)]
})
console.log('Rear contact (m/s)',impacts)
assert(!impacts[0]&&!impacts[1]&&impacts[2]>8&&impacts[2]<20)
const limits=await page.evaluate(()=>{
 const {G,player:p}=q,clearances=[]
 for(const side of [-1,1]){
  initRide(start,0,15);p.lean=side*.15;q.draw()
  const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
  q.crash.throwRider('Wipeout',{x:f*5-g*side,z:g*5+f*side,hard:12})
  go(70)
  // Compare actual visible mesh vertices with the road, not the pivot.
  if(!G.downed)throw Error('Expected a fallen bike')
  clearances.push(gap(G.bike,G.rider))
 }
 return clearances
})
console.log('Resting clearance (m)',limits)
assert(limits.every(m=>m>-.01&&m<.025))
// Optional traffic snapshots make camera changes comparable across builds.
// Keep the ordinary run with its live starting time and random crash seed.
const replay=process.env.REPLAY_FALLS==='1'
for(const index of [2,5,9]){
 await loadStart(index)
 const phases=replay?(index===2?Array.from({length:12},(_,i)=>i):[0]):[null]
 for(const phase of phases){
  const report=await page.evaluate(phase=>{
   const {G,player:p,ctx}=q
   const bridge=scoot.features.find(a=>a.name==='bridges')
   const step=dt=>bridge.step(dt,ctx)
   const random=Math.random
   if(phase!==null){
    ctx.time=60+phase*.37
    scoot.features.find(f=>f.name==='cars').frame(1/30,ctx)
    let seed=722
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
   }
   const lateral=[5,7,10,12,16,23,27,-6,-9,-12,-14,-24]
   let maxDrop=0,offDeck=0,recovered=0
   for(const side of lateral){
    initRide(start,1,15);step(0)
    const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
    q.crash.throwRider('Wipeout',{x:f*5-g*side,z:g*5+f*side,hard:15})
    let y=G.camera.position.y
    for(let i=0;i<320&&G.downed;i++){
     q.frame(1/60,step,true)
     maxDrop=Math.max(maxDrop,Math.abs(G.camera.position.y-y));y=G.camera.position.y
     if(!p.deck||G.downed&&!G.downed.riderDeck)offDeck++
    }
    if(!G.downed)recovered++
   }
   Math.random=random
   return {maxDrop,offDeck,recovered,cases:lateral.length}
  },phase)
  console.log('Bridge start',index,phase,report)
  assert(report.maxDrop<.22&&report.offDeck===0&&report.recovered===report.cases)
 }
}
await loadStart(8)
const orbit=await page.evaluate(()=>{
 const {G,ctx,player:p}=q
 let travel=0,turn=0,inside=0
 // Four corners around Grant Avenue where a single ray used to miss a wall.
 for(const [x,z] of [[2830,-2146.5],[2828,-2144.5],[2830,-2142.5],[2832,-2140.5]]){
  initRide({x,z,yaw:0},2);G.drag={}
  const cam=G.camera,prev=cam.position.clone(),rot=cam.quaternion.clone()
  for(let i=0;i<361;i++){
   G.orbit=i*Math.PI/180;q.draw(1/60)
   if(ctx.world.within(cam.position.x,cam.position.z,p.y))inside++
   travel=Math.max(travel,cam.position.distanceTo(prev))
   turn=Math.max(turn,cam.quaternion.angleTo(rot))
   prev.copy(cam.position);rot.copy(cam.quaternion)
  }
  G.drag=null
 }
 return {travel,turn,inside,errors:scoot.error}
})
console.log('Chinatown camera',orbit)
assert(orbit.travel<.65&&orbit.turn<.05&&orbit.inside===0&&!orbit.errors)
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
