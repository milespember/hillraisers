// Run against a local production build with GAME_URL and CHROME_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
;(async()=>{
// Preserve patrol sight at normal height and let a higher camera look
// over the same vehicle without changing which side of it the bikes are on.
const {screens}=await import('./src/pursuit.js')
const from={x:0,z:6,y:5},to={x:0,z:0,y:5}
const bus={x:0,z:3,y:5,len:12,wide:2.4,yaw:Math.PI/2}
assert(screens(from,to,[bus]))
assert(!screens(from,to,[bus],10,9))
assert(screens(from,to,[bus],6.6,6.1))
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
// Exercise the Hooligan HUD with the actual camera and street geometry.
const report=await page.evaluate(()=>{
 const {G,player:p,squad,cops,ctx}=q,cam=G.camera
 const f=Math.sin(p.yaw),g=-Math.cos(p.yaw)
 G.started=true;G.view=1;G.elapsed=10
 const position=(a,d,side)=>{
  a.x=p.x+f*d-g*side;a.z=p.z+g*d+f*side;a.yaw=p.yaw;a.y=q.ground(a.x,a.z)
  a.root.visible=true;q.showActor(a)
 }
 const read=(dt=.22)=>{
  G.elapsed+=dt;q.hud()
  return [...document.querySelectorAll('.rearTag:not([hidden])')].map(tag=>({
   label:tag.getAttribute('aria-label'),edge:tag.dataset.edge,angle:parseFloat(tag.firstChild.style.transform.slice(7)),
   ahead:tag.classList.contains('ahead'),pd:tag.classList.contains('unit')
  }))
 }
 const cars=ctx.traffic.cars,saved=cars.splice(0)
 const tags=()=>read().map(x=>x.label)
 const a=squad[0]
 for(const r of squad)r.root.visible=false
 G.instruments.reset();q.draw()
 const checks={}
 position(a,12,0);checks.inFront=tags()
 position(a,38,0);checks.far=read()
 position(a,28,0);checks.justInside=tags()
 position(a,17,0);checks.glimpse=tags();checks.near=tags()
 position(a,4,-13);checks.offLeft=read()
 position(a,16,0);read();read()
 const raw=ctx.world.height
 ctx.world.height=()=>p.y+10
 checks.crest=tags()
 ctx.world.height=raw
 read();read()
 const within=ctx.world.within
 ctx.world.within=()=>true
 checks.corner=tags()
 ctx.world.within=within
 read();read()
 cam.rotateY(1.62);checks.orbit=read();q.draw();read();read()
 const bus={kind:'bus',x:p.x+8*f,y:p.y,z:p.z+8*g,yaw:Math.PI-p.yaw,wide:2.4,len:9}
 cars.push(bus);checks.bus=tags();cars.pop()
 read();checks.clear=tags()
 position(a,0,-6);checks.left=read()
 position(a,-10,0);checks.behind=read()
 position(a,115,3);checks.distant=tags()
 a.root.visible=false;checks.inactive=tags()
 const patrol=(d,s)=>{
  const b=q.police.car.fresh(q.actor('cop',G.nextPatrol++))
  Object.assign(b,{v:8,job:'tail',seen:true,slot:cops.length,age:2,t:0,rest:1,path:[]})
  position(b,d,s);cops.push(b)
  return b
 }
 q.wanted.add(75);q.wanted.advance(1/120,0)
 const car=patrol(15,0);checks.visiblePD=tags()
 position(car,2,13);checks.offRight=read()
 position(car,150,0);checks.farPD=read()
 car.root.visible=false;cops.pop()
 checks.removed=tags()
 cars.push(...saved)
 for(const [i,d,s] of [[0,58,-4],[1,-12,9],[2,65,3],[3,20,-42]])position(squad[i],d,s)
 patrol(-14,-3);patrol(110,4);patrol(4,26);patrol(-96,-46)
 q.keys.KeyB=true;checks.behindView=tags()
 delete q.keys.KeyB;checks.mixed=read()
 return checks
})
console.log(report)
const s=report
assert.deepEqual([s.inFront,s.near,s.clear,s.visiblePD,s.inactive,s.removed,s.behindView],Array(7).fill([]))
assert.equal(s.far[0].edge,'top')
assert.equal(s.farPD[0].edge,'top')
assert.equal(s.behind[0].edge,'bottom')
assert.equal(s.left[0].edge,'left')
assert.equal(s.offLeft[0].edge,'left')
assert.equal(s.offRight[0].edge,'right')
assert.equal(s.orbit[0].edge,'right')
assert.deepEqual(new Set(s.mixed.map(m=>m.edge)),new Set(['top','left','right','bottom']))
assert(s.far[0].ahead&&!s.far[0].pd&&Math.abs(s.far[0].angle)<.01&&s.far[0].label==='Jax ahead, 125 ft')
assert(s.offLeft[0].angle< -1&&s.offLeft[0].ahead)
assert(s.offRight[0].angle>1&&s.offRight[0].pd&&s.offRight[0].ahead)
assert(Math.abs(s.left[0].angle+Math.PI/2)<.01&&Math.abs(s.behind[0].angle)>3.13)
assert(s.farPD[0].pd&&s.farPD[0].ahead)
for(const pick of [s.orbit,s.bus,s.crest,s.corner,s.justInside,s.glimpse,s.distant])assert.equal(pick.length,1)
assert(s.mixed.some(m=>m.ahead&&m.pd)&&s.mixed.some(m=>m.ahead&&!m.pd)&&s.mixed.some(m=>!m.ahead))
for(const [width,height] of [[1280,760],[1024,576],[1440,900],[1920,1080]]){
 await page.setViewportSize({width,height})
 await page.evaluate(()=>q.hud())
 await page.waitForTimeout(375)
 await page.evaluate(()=>q.hud())
 const boxes=await page.evaluate(()=>{
  const rows=[...document.querySelectorAll('.rearTag:not([hidden])')].map(e=>{
   const {left,right,top,bottom}=e.getBoundingClientRect()
   return {left,right,top,bottom,edge:e.dataset.edge,name:e.textContent}
  }).sort((a,b)=>a.left-b.left)
  const overlaps=[]
  for(const id of ['mini','boost','speed','pot','goal','ringTask','tower','risk','radio','crewKey','timer']){
   const r=document.getElementById(id).getBoundingClientRect()
   if(rows.some(a=>a.left<r.right&&a.right>r.left&&a.top<r.bottom&&a.bottom>r.top))overlaps.push(id)
  }
  return {rows,overlaps}
 })
 console.log(width,boxes.rows.map(m=>m.name),boxes.overlaps)
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+width+'.jpg',quality:88})
 assert(boxes.rows.length>=4)
 for(const m of boxes.rows){
  assert(m.left>=0&&m.right<=width&&m.top>=0&&m.bottom<=height)
  assert(({top:m.top<15,bottom:m.bottom>height-45,left:m.left<15,right:m.right>width-15})[m.edge])
 }
 assert.deepEqual(boxes.overlaps,[])
 // Cross bearings quickly, as on a hairpin, and check every HUD sample.
 assert(await page.evaluate(()=>{
  const {player,G}=q,yaw=player.yaw
  for(let i=0;i<100;i++){
   player.yaw=yaw+Math.PI*2*i/100;G.camera.rotation.set(0,-player.yaw,0,'YXZ');G.elapsed+=.035;q.hud()
   const r=[...document.querySelectorAll('.rearTag:not([hidden])')].map(t=>t.getBoundingClientRect()).sort((a,b)=>a.x-b.x)
   for(const [j,b] of r.entries())for(const a of r.slice(0,j)){
    if(a.right>=b.left&&a.bottom>=b.top&&b.bottom>=a.top)throw Error('Turn '+i+' overlap '+JSON.stringify([a,b]))
   }
  }
  player.yaw=yaw;G.elapsed+=.3;q.draw();q.hud()
  return true
 }))
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
