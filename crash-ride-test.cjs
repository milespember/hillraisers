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
await page.evaluate(()=>{
 const {G,player:p}=q
 G.started=true;G.view=0;G.collisionTime=0;G.elapsed=4
 p.v=18;p.lean=.18;q.draw()
 const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
 q.crash.throwRider('Wipeout',{x:f*13-g*4,z:g*13+f*4,hard:15})
 window.runTo=t=>{while(G.elapsed<4+t&&q.state.mode==='ride')q.frame(1/60,()=>{},true);q.hud()}
})
const frames=[]
for(const time of [.16,.6,1.2,1.8,2.6,3.8,4.5]){
 const state=await page.evaluate(t=>{
  runTo(t)
  const {G}=q
  G.scene.updateMatrixWorld(true)
  return {t,down:!!G.downed,progress:G.downed?.progress,still:G.downed?.still,linked:G.helmet.parent===G.torso&&G.torso.parent===G.rider,attached:G.rider.parent===G.bike,
   arms:G.torso.children.filter(c=>c.isGroup).length}
 },time)
 frames.push(state)
 if(process.env.CAPTURE&&state.down){
  await page.waitForTimeout(160)
  await page.screenshot({path:process.env.CAPTURE+time+'.jpg',quality:85})
 }
}
console.table(frames)
assert(frames[0].down && !frames.at(-1).down)
for(const frame of frames){
 assert(frame.linked&&frame.attached!==frame.down,'broken rider hierarchy')
 // The helmet stays. Both forearms and both gloves leave the bike with it.
 assert.equal(frame.arms,frame.down?5:1)
}
// Use real render interpolation through the handoff back to the bike.
const camera=await page.evaluate(()=>{
 const {G,player:p}=q,results=[]
 for(const [view,hz,blocked] of [[0,60],[1,60],[2,30],[1,24],[1,60,true]]){
  const cars=q.ctx.traffic.cars
  G.view=view;q.place(start,false);G.started=true;G.collisionTime=0
  p.v=18;p.lean=.24;q.draw()
  const f=Math.sin(p.yaw),g=-Math.cos(p.yaw),cam=G.camera
  // A queue across the lane forces a more distant safe remount.
  const saved=blocked?cars.splice(0):null
  // Cover both ends of the slide even when another moving rider changes
  // the bike's stopping point. Leave the same camera limits in place.
  if(blocked)for(const d of [-4,7,18])cars.push({x:p.x+f*d,z:p.z+g*d,y:p.y,yaw:Math.PI-p.yaw,speed:0,len:11,wide:11})
  let gap=0,roof,clearance=Infinity
  let prev=cam.position.clone(),rot=cam.quaternion.clone(),dy=0,turn=0,remount=0,at=0,largest=0,elapsed=0
  q.crash.throwRider('Wipeout',{x:f*9-g*2.5,z:g*9+f*2.5,hard:12})
  for(let i=0;i<hz*5;i++){
   const down=!!G.downed
   q.frame(1/hz,()=>{},true)
   const delta=Math.abs(cam.position.y-prev.y)
   if(delta>dy){dy=delta;at=i/hz}
   turn=Math.max(turn,rot.angleTo(cam.quaternion))
   largest=Math.max(largest,prev.distanceTo(cam.position))
   if(down&&!G.downed){remount=delta;elapsed=i/hz;gap=Math.hypot(cam.position.x-p.x,cam.position.z-p.z)}
   if(blocked&&down&&!G.downed){
    // A stopped car between the viewpoint and the remount. Neither
    // endpoint is inside the car, but the path back crosses its roof.
    const c=cam.position,x=(p.x+c.x)*.5,z=(p.z+c.z)*.5,y=q.ground(x,z)
    const truck={x,y,z,yaw:Math.atan2(p.x-c.x,p.z-c.z)+Math.PI/2,len:4.6,wide:2,high:1.94}
    roof={x,y,z,kind:'car',r:1,ref:truck}
    q.ctx.world.moving.add(roof)
   }
   if(roof){
    const c=cam.position,a=roof.ref
    const across=Math.abs((c.x-a.x)*Math.cos(a.yaw)-(c.z-a.z)*Math.sin(a.yaw))
    if(across<1)clearance=Math.min(clearance,c.y-a.y-a.high)
   }
   prev.copy(cam.position);rot.copy(cam.quaternion)
  }
  if(blocked)cars.splice(0,cars.length,...saved)
  if(roof)q.ctx.world.moving.delete(roof)
  results.push({view,hz,dy,at,turn,remount,elapsed,largest,gap,clearance})
 }
 return results
})
console.table(camera)
assert(camera.at(-1).gap>9,'blocked lane did not exercise distant recovery')
assert(camera.at(-1).clearance>.17&&Number.isFinite(camera.at(-1).clearance),'remount through vehicle')
for(const {hz,elapsed,dy,turn,remount,largest} of camera){
 assert(elapsed>0,'did not remount')
 assert(remount<.08,'camera jumped vertically on remount')
 assert(dy*hz<8&&turn*hz<4&&largest*hz<22,'abrupt camera movement during fall')
}
// A square impact can stop the bike almost instantly. A held throttle
// must not skip the pause, even at the same speed as a mild fall.
const timings=await page.evaluate(()=>{
 const {G,player:p}=q
 return [['Wipeout',5,false],['Wall impact',10,false],['Wall impact',10,true],['Traffic collision',22,true]].map(([reason,hard,held])=>{
  q.place(start,false);G.started=true;G.collisionTime=0;G.keys.KeyW=held
  p.v=0;q.draw();q.crash.throwRider(reason,{x:0,z:0,hard})
  const d=G.downed
  let regressed=false,previous=0,mid=0
  for(let i=0;i<720&&G.downed;i++){
   q.crash.step(1/120)
   if(d.progress<previous)regressed=true
   previous=d.progress
   if(i===119){
    q.hud();mid=Number(document.getElementById('incident').style.getPropertyValue('--recovered'))
    if(/hold|press/i.test(document.getElementById('incidentHelp').textContent))throw Error('unexpected remount prompt')
   }
  }
  G.keys.KeyW=false
  return {reason,held,elapsed:d.t,still:d.still,remounted:!G.downed,mid,regressed}
 })
})
console.table(timings)
for(const t of timings)assert(t.remounted&&!t.regressed&&t.mid>0&&t.mid<1)
assert(timings[0].elapsed>=1.8&&timings[0].elapsed<timings[1].elapsed)
assert(timings[1].elapsed>=2.6&&timings[1].still>=.95)
assert(Math.abs(timings[1].elapsed-timings[2].elapsed)<.03)
assert(timings[3].elapsed>timings[2].elapsed)
await page.evaluate(()=>{
 const {G,player:p,wanted,police,cops}=q
 q.place(start,false);G.collisionTime=0;G.started=true
 wanted.add(90);wanted.advance(1/120,0)
 const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
 for(const [a,l] of [[-6,0],[7,0],[-2,-3],[-2,3]]){
  const x=p.x+f*a-g*l,z=p.z+g*a+f*l
  const u=police.car.fresh(q.actor('cop',G.nextPatrol++))
  Object.assign(u,{x,z,y:q.ground(x,z),v:0,yaw:p.yaw,age:4,slot:cops.length,rest:1,flank:0,t:0,seen:true,job:'tail',path:[],repath:0,searchAt:0})
  cops.push(u);q.showActor(u)
 }
 for(let i=0;i<142;i++){G.elapsed+=1/120;police.step(1/120)}
 q.draw()
 q.crash.throwRider('Taken out',{x:f*.7,z:g*.7,hard:7})
})
const sample=await page.evaluate(()=>{
 const {G,player:p,cops}=q,rows=[]
 const start=G.elapsed
 let loss=0,peak=0,remount=null
 for(let i=0;i<720&&q.state.mode==='ride';i++){
  q.step(1/120)
  const time=G.elapsed-start
  if(!G.downed&&remount==null)remount=time
  peak=Math.max(peak,q.state.bust);loss=Math.max(loss,peak-q.state.bust)
  if(i%30===0){q.hud();rows.push([time.toFixed(2),!!G.downed,q.state.bust.toFixed(2),q.state.arrestPhase,document.getElementById('riskTime').textContent,Math.min(...cops.map(u=>q.dist(u,p))).toFixed(1)])}
 }
 return {rows,remount,loss,mode:q.state.mode,help:document.getElementById('incidentHelp').textContent}
})
console.log(sample)
// With all four exits blocked, the arrest can complete before the rider
// gets back up. In that case verify no escape through the police line.
assert(sample.rows[0][1] && +sample.rows[0][2]>0)
if(sample.remount===null){
 assert(sample.rows.every(row=>row[1]&&+row[5]<5))
 assert.match(sample.help,/Arrest in progress/)
}else assert(sample.remount>0)
assert.equal(sample.loss,0,'arrest meter drained while boxed in')
assert.equal(sample.mode,'caught')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
