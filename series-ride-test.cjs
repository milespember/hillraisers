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
assert(await page.evaluate(()=>q.race.order().findIndex(r=>r.you)+1===q.race.position()),'starting leaderboard disagrees with place')
// One vehicle, seven metres in front. Only a car moving with us on the
// same road should add draft. Traffic uses +Z as its forward axis.
const draft=await page.evaluate(()=>{
 const {G,player:p,ctx,squad}=q, cars=ctx.traffic.cars, saved=cars.splice(0)
 const visible=squad.map(a=>a.root.visible),boost=G.boost
 try{
  G.started=true
  const follow=(aligned,height)=>{
   for(const a of squad)a.root.visible=false
   p.v=18;p.draft=0
   cars[0]={x:p.x+Math.sin(p.yaw)*7,z:p.z-Math.cos(p.yaw)*7,y:p.y+height,
     speed:18,yaw:(aligned?Math.PI:0)-p.yaw}
   q.step(1/120)
   return p.draft
  }
  return [follow(false,0),follow(true,8),follow(true,0)]
 }finally{
  cars.splice(0,cars.length,...saved)
  squad.forEach((a,i)=>a.root.visible=visible[i])
  G.boost=boost;q.place(start,false)
 }
})
console.log('Draft',draft)
assert(draft[0]===0&&draft[1]===0&&draft[2]>.01)
// Finish the first sprint with a late rival, then drive the last ring and
// the police search through the real fixed-step update and recap UI.
const result=await page.evaluate(()=>{
 const {G,race,player:p,squad,wanted}=q
 G.started=true
 // Check the rendered line too. An empty route can still draw a straight
 // segment back to the last ring if the map keeps its old destination.
 function radarRoutes(){
  const ctx=document.querySelector('#radar').getContext('2d'),colors=[]
  const stroke=ctx.stroke
  ctx.stroke=function(...args){
   if(this.strokeStyle==='#dffe2b'||this.strokeStyle==='#ff9f49')colors.push(this.strokeStyle)
   return stroke.apply(this,args)
  }
  try{q.hud();return colors}finally{delete ctx.stroke}
 }
 const sprint=radarRoutes()
 const rival=squad[0],goal=race.leg.meet
 const blocked=race.arrive()===null
 goal.arrived=true
 const finish=race.arrive()
 const paid=race.tallyFor(rival.id)
 const save={x:rival.x,z:rival.z}
 rival.x=goal.x;rival.z=goal.z;rival.race.i=race.leg.nodes.length-1
 race.step(1/120)
 const late=race.tallyFor(rival.id)
 rival.x=save.x;rival.z=save.z
 wanted.add(55);q.step(1/120)
 const ring=G.meet={...q.meet,x:p.x,z:p.z,kind:1,arrived:false,
  gate:{dx:Math.sin(p.yaw),dz:-Math.cos(p.yaw),half:6},brief:{name:'Checkpoint',reward:350}}
 for(let i=2;i<=5;i++){
  race.begin(ring,[ring])
  ring.arrived=i<5
  if(ring.arrived)race.arrive()
 }
 // Starting on the line without crossing cannot launch the getaway or bank points.
 const before=G.rep
 q.step(1/120)
 const through=!race.finale&&before===G.rep&&!ring.arrived
 // Already part-way through a low-level search when we reach ring five.
 wanted.engaged=true
 wanted.loud=0;wanted.track(4,false)
 // Cross the final gate on the next physics tick.
 p.v=11;p.wheel=.61
 ring.x=p.x+.03*ring.gate.dx;ring.z=p.z+.03*ring.gate.dz
 q.step(1/120)
 const response=[wanted.level,wanted.searching,Math.round(wanted.hiddenTime)]
 // Set the front wheel down before hiding. Continuing a stunt pauses the search.
 q.place(start,false)
 const getaway=radarRoutes()
 G.pin=goal;q.navigate()
 const pinned=radarRoutes()
 G.pin=null;q.navigate()
 const cleared=radarRoutes()
 // Skip the wait and complete the search using the real escape handler.
 wanted.loud=0;wanted.unseen=6;wanted.searching=true;wanted.peak=wanted.heat
 wanted.hiddenTime=wanted.duration-.003
 q.step(1/120)
 for(let i=0;i<240&&G.mode==='ride';i++)q.frame(1/60,()=>{},true)
 return {sprint,getaway,pinned,cleared,blocked,through,finale:race.finale,first:finish.place,paid,late,response,over:race.over,mode:G.mode,escapes:G.escapes,
  outcome:document.querySelector('#outcome').textContent,rows:document.querySelectorAll('#crewTable li').length}
})
console.log(result)
assert(result.blocked&&result.through&&result.finale)
assert.deepEqual(result.sprint,['#dffe2b'])
assert.deepEqual(result.getaway,[])
assert.deepEqual(result.pinned,['#ff9f49'])
assert.deepEqual(result.cleared,[])
assert.equal(result.first,1)
assert(result.paid>0)
assert.equal(result.paid,result.late,'rival received a second payout after the finish')
assert.deepEqual(result.response,[5,false,0])
assert(result.over?.won&&result.escapes===1)
assert.equal(result.mode,'over')
assert.equal(result.rows,5)
assert.equal(result.outcome,'Crew champion')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
