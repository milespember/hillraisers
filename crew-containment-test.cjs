// Run against a local production build with GAME_URL and CHROME_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
const box=()=>{
 const {G,player:p,cops,police,wanted,ctx}=q,dt=1/120,fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw)
 const spot=(a,l)=>({x:p.x+a*fx-l*fz,z:p.z+a*fz+l*fx})
 // Start the four SUVs out of dispatch order and with two tailing in line.
 G.started=true;G.collisionTime=0;wanted.add(90);wanted.advance(dt,0)
 const road=q.nearest(p),lat=(road.x-p.x)*(-fz)+(road.z-p.z)*fx
 if(road.d>-4&&road.s.r>4){Object.assign(p,spot(0,lat));p.y=q.ground(p.x,p.z)}
 for(const [a,l,v] of [[-12,-3,8],[-19,-3,13],[-13,3,9],[11,0,3]]){
  const b=spot(a,l),u=police.car.fresh(q.actor('cop',G.nextPatrol++))
  Object.assign(u,b,{yaw:p.yaw+(a>0?Math.PI:0),v,y:q.ground(b.x,b.z),age:4,slot:cops.length,seen:true,job:'tail',t:0,rest:1,flank:0,repath:0,path:[],searchAt:0})
  cops.push(u);q.showActor(u)
 }
 let overlapSteps=0,peak=0
 for(let i=0;i<120*5.5&&q.state.mode==='ride';i++){
  G.elapsed+=dt;G.clock+=dt;police.step(dt)
  const all=cops.concat(police.wrecks,police.barricade,q.returning)
  let worst=0
  for(let a of all)for(let b of all)if(a!==b&&Math.abs(a.y-b.y)<2.1){
   let depth=1000
   for(const angle of [a.yaw,b.yaw])for(let yaw of [angle,angle+Math.PI/2]){
    let span=u=>2.575*Math.abs(Math.cos(yaw-u.yaw))+1.02*Math.abs(Math.sin(yaw-u.yaw))
    depth=Math.min(depth,span(a)+span(b)-Math.abs((b.x-a.x)*Math.sin(yaw)-(b.z-a.z)*Math.cos(yaw)))
   }
   worst=Math.max(worst,depth)
  }
  if(worst>.001)overlapSteps++
  peak=Math.max(peak,worst)
 }
 q.hud();q.draw()
 return {elapsed:G.elapsed,overlapSteps,peak,bust:q.state.bust,road:road.s.r,station:cops.map(u=>[u.job,u.station?.name,((u.x-p.x)*fx+(u.z-p.z)*fz).toFixed(1),((u.x-p.x)*(-fz)+(u.z-p.z)*fx).toFixed(1),u.v.toFixed(1)])}
}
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
const res=await page.evaluate(()=>{
 const {G,player,squad,race}=q;G.started=true
 const events=[]
 if(race.fell){
  const old=race.fell
  race.fell=a=>{events.push([a.id,G.elapsed,a.v,a.frontHit?.kind]);old(a)}
 }
 const rows=[]
 for(const [trial,dt] of [[0,1/30],[1,1/60],[2,1/20],[3,1/30]]){
  seed(trial+237)
  Object.assign(player,start);G.started=true;G.elapsed=0;G.weather=trial===3?2:0
  q.wanted.reset();q.resetActors()
  const {nodes,meet}=race.leg
  race.begin(meet,nodes)
  let i=0,travel=0,prev=events.length,stopped=0,hardStops=0
  for(let j=0;j<Math.round(24/dt);j++){
   const ticks=Math.round(dt*120)
   let dest=nodes[i]
   while(i<nodes.length-1&&q.dist(player,dest)<2)dest=nodes[++i]
   player.yaw=Math.atan2(dest.x-player.x,player.z-dest.z)
   player.v=Math.min(15,9*G.elapsed)
   if(q.dist(player,meet)<15)break
   player.x+=Math.sin(player.yaw)*player.v*dt;player.z-=Math.cos(player.yaw)*player.v*dt
   player.y=q.ground(player.x,player.z)
   travel+=player.v*dt
   const speeds=squad.map(a=>a.v)
   for(let k=0;k<ticks;k++){
    G.elapsed+=1/120;G.clock+=1/120
    race.step(1/120);q.stepActors(1/120)
   }
   q.update(dt)
   hardStops+=squad.filter((a,i)=>speeds[i]-a.v>8).length
   if(G.elapsed>2)stopped+=dt*squad.filter(a=>Math.abs(a.v)<1).length
  }
  rows.push({trial,hardStops,travel:Math.round(travel),falls:events.length-prev,stopped:Math.round(stopped*10)/10,gaps:squad.map(a=>Math.round(a.race.left-race.leg.hero))})
 }
 return {rows,events:events.slice(0,18)}
})
console.log(res)
await page.goto('about:blank')
await startRide()
const result=await page.evaluate(box)
console.log(result)
assert.equal(result.overlapSteps,0)
assert.equal(new Set(result.station.map(s=>s[1])).size,4)
assert(result.bust>.7)
assert.equal(res.events.length,0)
for(const row of res.rows){
 assert(row.stopped<2&&row.hardStops===0)
 assert(row.gaps.every(g=>Number.isFinite(g)&&g<45))
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
