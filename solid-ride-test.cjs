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
const loadStart=async i=>{
 await page.evaluate(i=>{q.crash.reset();q.G.started=false;q.G.keys={};q.place(q.starts[i][1]);scoot.freeze=false},i)
 await page.waitForFunction(()=>!q.pending&&q.ctx.world.settled(q.player.x,q.player.z,60),null,{timeout:45000})
 await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
}
// Exercise contacts on real geometry with the other AI traffic isolated.
const contacts=await page.evaluate(()=>{
 const {G,player:p,squad,police,ctx}=q,w=ctx.world,old=w.moving
 w.moving=new Set()
 try{
  const ref={...p},f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
  const place=(a,l=0)=>({x:ref.x+a*f-l*g,z:ref.z+a*g+l*f,y:ref.y,yaw:ref.yaw,deck:null})
  const pos=b=>(b.x-ref.x)*f+(b.z-ref.z)*g
  G.started=true;G.elapsed=2;G.collisionTime=0
  const runs=[]
  for(const type of ['crew','atv']){
   const a=squad.find(r=>r.type===type)
   for(const b of squad)b.root.visible=b===a
   for(const vehicle of ['bike','cop','barricade']){
    const cop=vehicle!=='bike',fixed=vehicle==='barricade'
    const b=cop?police.car.fresh(q.actor('cop',G.nextPatrol++)):p
    if(cop){q.place(place(-12),false);police.barricade.push(b)}
    Object.assign(b,place(-5),{v:fixed?0:12})
    if(cop)b.job=fixed?'roadblock':'tail'
    Object.assign(a,place(0),{v:fixed?15:0,rate:0})
    if(fixed)a.yaw+=Math.PI
    a.root.visible=true;q.showActor(a)
    let gap=Infinity
    for(let i=0;i<60;i++){
     if(!fixed){b.x+=f*b.v/120;b.z+=g*b.v/120}
     a.x+=Math.sin(a.yaw)*a.v/120;a.z-=Math.cos(a.yaw)*a.v/120
     police.crewContacts()
     gap=Math.min(gap,pos(a)-pos(b))
     G.elapsed+=1/120
    }
    runs.push({type,vehicle,gap:+gap.toFixed(3),speed:+(fixed?a.v:b.v).toFixed(2)})
    if(cop){police.barricade.pop();b.root.visible=false}
   }
  }
  for(const a of squad)a.root.visible=false
  q.place(ref,false)
  return runs
 }finally{w.moving=old}
})
console.log('contacts',contacts)
for(const r of contacts){assert(r.gap>=(r.vehicle==='bike'?2.17:3.78));assert(r.speed<(r.vehicle==='barricade'?1:12));if(r.vehicle==='cop')assert(r.speed>8)}

const chase=await page.evaluate(()=>{
 const {player:p,G,police,cops,ctx}=q,w=ctx.world,old=w.moving
 w.moving=new Set()
 try{
  const ref={...p},f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
  function place(a,l){
   const x=ref.x+a*f-l*g,z=ref.z+a*g+l*f
   return {x,z,y:q.ground(x,z),yaw:p.yaw,deck:null}
  }
  const u=police.car.fresh(q.actor('cop',G.nextPatrol++))
  Object.assign(u,place(-6,-2),{v:7,job:'tail',slot:0,rest:1,age:4,t:0,seen:true,path:[],repath:0,flank:1})
  q.showActor(u);cops.push(u)
  q.place(place(16,18),false)
  G.started=true;G.elapsed=0;G.weather=0;G.crashTimer=0
  police.startGetaway()
  const steps=[],initial=q.dist(u,p)
  let first=null,closest=initial,onGrass=0
  for(let i=0;i<600&&q.state.mode==='ride';i++){
   G.elapsed+=1/120;G.clock+=1/120
   police.step(1/120)
   if(u.cut)first??=G.elapsed
   if(u.offroad)onGrass++
   closest=Math.min(closest,q.dist(u,p))
   if(i%60===0)steps.push([+(i/120).toFixed(1),+q.dist(u,p).toFixed(2),+u.v.toFixed(2),u.cut?.length||0,w.surface(u.x,u.z),u.seen,u.job])
  }
  q.clearCops();q.wanted.reset()
  return {initial,first,closest,onGrass,steps}
 }finally{w.moving=old}
})
console.log('Great Highway',chase)
assert(chase.first>=.59&&chase.first<1.2)
assert(chase.onGrass>80&&chase.closest<8)
await loadStart(11)
const walls=await page.evaluate(()=>{
 const w=q.ctx.world,moving=w.moving
 w.moving=new Set()
 try{
  const hits={front:0,panel:0,wall:0,garden:0},checked={...hits}
  const impacts={}
  // Ride into a free-standing section from a clear approach at 72 km/h.
  // Use the actual wheel probes and keep damage disabled between attempts.
  function strike(k,x,z,fx,fz){
   const p=q.player
   for(const side of [-1,1]){
    const u=fx*side,v=fz*side
    if(![1.1,1.6,2.1,2.6,3.1].every(d=>w.free(x-u*d,z-v*d,q.ground(x,z),.45)))continue
    q.place({x:x-u*2.2,z:z-v*2.2,yaw:Math.atan2(u,-v),deck:null},false)
    q.G.collisionTime=10;p.v=20
    for(let frame=0;frame<20;frame++){
     if(!q.cityMove(p,p.x+u/6,p.z+v/6,20,1/120)){
      impacts[k]=+((x-p.x)*u+(z-p.z)*v).toFixed(2)
      return
     }
    }
    throw Error('Passed through '+k)
   }
  }
  for(const tile of w.slots.values()){
   const n=tile.near
   if(!n)continue
   for(let i=0;i<n.tops.length;i++){
    if(!Number.isFinite(n.tops[i]))continue
    if(n.fat[i]>.10&&n.fat[i]<.12)continue
    const k=n.fat[i]>.12?'wall':n.fat[i]>.04?'panel':n.fat[i]>.02?'garden':'front'
    if(checked[k]>=100&&impacts[k])continue
    const j=i*4,x=(n.seg[j]+n.seg[j+2])/2,z=(n.seg[j+1]+n.seg[j+3])/2
    if(!w.settled(x,z,3)||q.ground(x,z)>n.tops[i])continue
    const dx=n.seg[j+2]-n.seg[j],dz=n.seg[j+3]-n.seg[j+1],len=Math.hypot(dx,dz)
    if(len>1.4&&!impacts[k])strike(k,x,z,-dz/len,dx/len)
    if(checked[k]>=100)continue
    checked[k]++
    if(w.collide(x,z,.345,q.ground(x,z)).hit)hits[k]++
   }
  }
  return {hits,checked,impacts}
 }finally{w.moving=moving}
})
console.log('Residential contact probes',walls)
assert.deepEqual(walls.hits,walls.checked)
for(const kind of ['front','garden','panel','wall'])assert(walls.impacts[kind]>.95)
assert(Object.values(walls.checked).every(n=>n>10))
await loadStart(2)
const setup=await page.evaluate(()=>{
 const {ctx,player:p,G}=q
 const cars=()=>Array.from(new Set([...ctx.world.moving].map(s=>s.ref).filter(a=>a?.discs)))
 const c=cars().filter(a=>Math.abs(a.y-p.y)<1.1&&q.dist(a,p)<51&&Math.cos(a.yaw+p.yaw)<-.92)
   .sort((a,b)=>q.dist(a,p)-q.dist(b,p))[0]
 if(!c)return {count:cars().length}
 const yaw=-c.yaw,x=c.x+Math.sin(c.yaw)*22,z=c.z+Math.cos(c.yaw)*22
 window.leadId=c.id;window.cars=cars
 q.place({x,z,yaw,deck:q.nextDeck(p,x,z)||p.deck},false)
 G.started=true;G.collisionTime=0;p.v=14;G.keys={ArrowUp:true}
 for(let i=0;i<12;i++)q.draw(.05)
 q.hud()
 return {id:c.id,count:cars().length,gap:q.dist(p,c),speed:c.speed}
})
console.log('Bay Bridge wrong way',setup)
assert(setup.id!==undefined)
await page.waitForTimeout(450)
if(process.env.SHOT)await page.screenshot({path:'shots/audit/oncoming.jpg'})
const oncoming=await page.evaluate(()=>{
 const {ctx,G,player:p}=q
 const f=scoot.features.find(t=>t.name==='freeway'),vehicles=scoot.features.find(t=>t.name==='cars')
 let nearest=100,missed=0
 for(let i=0;i<60&&!G.downed;i++){
  const car=cars().find(a=>a.id===leadId)
  if(!car){missed++;break}
  nearest=Math.min(nearest,q.dist(p,car))
  ctx.time+=1/60;ctx.u.time.value=ctx.time
  q.frame(1/60,dt=>f.step(dt,ctx),true)
  vehicles.frame(1/60,ctx)
 }
 return {nearest,missed,crashed:!!G.downed,errors:scoot.error}
})
console.log('Oncoming',oncoming)
assert(oncoming.nearest<5&&oncoming.crashed&&oncoming.missed===0&&oncoming.errors===0)
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
