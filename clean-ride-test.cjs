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
// Use actual city road classifications and dispatch, with the speed fixed
// independently of the throttle to check the narrow band above 80 mph.
const heat=await page.evaluate(()=>{
 const {G,player:p,wanted,police,roads}=q
 G.started=true;G.blockTime=0
 function sample(pos,mph,time){
  q.place(pos,false);police.reset();wanted.add(20);p.v=mph*.44704
  for(let i=0;i<120*time;i++)police.step(1/120)
  q.hud()
  return [q.nearest(p).s.n,wanted.heat,document.getElementById('heatHint').textContent]
 }
 const s=roads.find(s=>s.main&&s.fw&&s.bridge&&s.l>25)
 const freeway=q.on(s,s.l/2)
 return [sample(start,40,5),sample(start,40,7),sample(start,60,7),sample(freeway,80,7),sample(freeway,81,7)]
})
console.log('Heat',heat)
assert(Math.abs(heat[0][1]-20)<1e-6&&heat[1][1]<18&&heat[2][1]>20)
assert(heat[3][1]<18&&heat[4][1]>20)
assert(heat.every(row=>!row[2].includes('22 mph')))
const clearance=await page.evaluate(()=>{
 const {G,player:p,ctx,police,cops}=q,cam=G.camera
 q.place(start,false);q.clearCops();police.reset();G.started=true
 const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
 ctx.world.moving=new Set()
 ctx.traffic.cars.splice(0)
 window.unit=(along,side)=>{
  const x=p.x+along*f-side*g,z=p.z+along*g+side*f
  const a=police.car.fresh(q.actor('cop',G.nextPatrol++))
  Object.assign(a,{x,z,y:q.ground(x,z),v:0,yaw:p.yaw,age:4,slot:cops.length,rest:1,t:0,seen:true,job:'tail',path:[],repath:0,searchAt:0})
  cops.push(a);q.showActor(a);return a
 }
 const eye=()=>cam.position.clone()
 const results=[]
 for(const sign of [-1,1]){
  G.view=1;p.lean=sign*.75;q.draw(0)
  const original=eye(),a=unit(0,-sign*1.67)
  const gap=c=>Math.abs((c.z-a.z)*f-(c.x-a.x)*g)-1.12
  q.draw(0)
  results.push({kind:'Patrol '+sign,before:gap(original),after:gap(eye())})
  G.view=0;q.draw(0)
  G.helmet.updateWorldMatrix(true,false)
  const helmet=eye().set(0,1.66,-.14).applyMatrix4(G.helmet.matrixWorld)
  results.push({kind:'Helmet '+sign,before:gap(original),after:gap(helmet)})
  q.clearCops()
 }
 p.lean=0
 for(const mode of ['rear','chase','orbit','fall']){
  G.view=mode==='fall'?1:0;G.keys.KeyB=mode==='rear'
  G.orbit=mode==='orbit'?1.25:0
  if(mode==='fall'){
   q.crash.throwRider('Taken out',{x:f,z:g,hard:7})
   for(let i=0;i<80;i++){q.step(1/120);q.draw(1/120)}
  }
  q.draw(0);const c=eye()
  const truck={x:c.x,y:p.y,z:c.z,yaw:Math.PI-p.yaw,wide:2.5,len:7,high:3.6}
  if(mode==='rear'){truck.x-=f*3;truck.z-=g*3}
  const gap=v=>Math.max(v.y-truck.y-truck.high,
    Math.abs((v.x-truck.x)*f+(v.z-truck.z)*g)-3.5,Math.abs((v.z-truck.z)*f-(v.x-truck.x)*g)-1.25)
  ctx.world.moving.add({...truck,ref:truck,r:1.25,kind:'car'})
  q.draw(0)
  results.push({kind:mode,before:gap(c),after:gap(eye())})
  ctx.world.moving.clear();delete G.keys.KeyB
 }
 q.crash.reset();q.place(start,false);G.view=1;p.lean=.72
 q.draw(0)
 const tree=eye(),r=.18
 ctx.world.moving.add({x:tree.x,z:tree.z,y:p.y,kind:'pole',r})
 q.draw(0)
 results.push({kind:'Post',before:-r,after:tree.distanceTo(eye())-r})
 ctx.world.moving.clear()
 // Use real loaded city geometry. Position the tyres on the open side
 // and lean more than a metre toward each wall or parked vehicle.
 const w=ctx.world
 for(const kind of ['wall','car']){
  let found=false
  search:for(const slot of w.slots.values()){
   const n=slot.near
   if(!n)continue
   for(let i=0;i<n.fat.length;i++){
    if((n.who[i]<0)!==(kind==='wall')||n.fat[i]<0)continue
    const j=i*4,dx=n.seg[j+2]-n.seg[j],dz=n.seg[j+3]-n.seg[j+1],l=Math.hypot(dx,dz)
    const x=n.seg[j]+dx*.5,z=n.seg[j+1]+dz*.5
    if(l<2||Math.hypot(x-start.x,z-start.z)>180||n.tops[i]<w.height(x,z)+2)continue
    for(const sign of [-1,1]){
     const nx=sign*dz/l,nz=-sign*dx/l,d=n.fat[i]+.85
     const a={x:x+nx*d,z:z+nz*d,yaw:Math.atan2(nz,nx)}
     const h=w.height(a.x,a.z)
     if(w.within(a.x,a.z,h)||w.collide(a.x,a.z,.72,h,false).hit)continue
     if(w.collide(x+nx*n.fat[i],z+nz*n.fat[i],.15,h+1.3,false).hit?.kind!==kind)continue
     q.place(a,false);p.lean=.75;G.view=1;q.draw(0)
     const gap=c=>(c.x-x)*nx+(c.z-z)*nz-n.fat[i]
     const raw=eye().set(-p.lean*.041,1.638,.093).applyMatrix4(G.bike.matrixWorld)
     results.push({kind,before:gap(raw),after:gap(eye())})
     found=true;break search
    }
   }
  }
  if(!found)throw new Error('No loaded collision fixture for '+kind)
 }
 return results
})
console.table(clearance)
for(const c of clearance)assert(c.before<0&&c.after>.17,c.kind+' camera inside a solid')
// A single SUV moving to close the box used to flash "Pulling away" and
// add time back to the countdown with no input from the stopped rider.
const arrest=await page.evaluate(()=>{
 const {G,player:p,police,wanted}=q,dt=1/120
 seed(42);q.clearCops();police.reset();q.place(start,false)
 G.started=true;G.collisionTime=0;G.view=0;G.elapsed=15;G.keys={}
 wanted.add(52);wanted.advance(dt,0)
 unit(-5,0)
 for(let i=0;i<120;i++){G.elapsed+=dt;police.step(dt)}
 const initial=q.state.bust
 p.v=8;q.draw()
 q.crash.throwRider('Taken out',{x:8*Math.sin(p.yaw),z:-8*Math.cos(p.yaw),hard:12})
 let loss=0,peak=initial,slideChange=0,paused=false,backwards=false,previous=Infinity
 for(let i=0;i<750&&q.state.mode==='ride';i++){
  q.step(dt)
  if(q.state.mode!=='ride')break
  const d=G.downed,b=q.state.bust
  peak=Math.max(peak,b);loss=Math.max(loss,peak-b)
  if(d&&Math.hypot(d.x,d.z)>=4)slideChange=Math.max(slideChange,Math.abs(b-initial))
  if(i%4===0){
   q.hud()
   const text=document.getElementById('riskTime').textContent
   const remaining=parseFloat(text)
   if(!text||remaining>previous)backwards=true
   previous=remaining
   if(document.getElementById('riskTitle').textContent==='Arrest paused')paused=true
  }
 }
 return {initial,peak,slideChange,paused,loss,backwards,mode:q.state.mode}
})
console.log('Guarded crash',arrest)
assert(arrest.initial>0&&arrest.paused&&arrest.slideChange===0)
assert(!arrest.loss&&!arrest.backwards&&arrest.mode==='caught')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
