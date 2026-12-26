// Ordinary good sense, checked in the running city: starts and flips are on
// the right side of the road, routes do not run against the traffic, and no
// vehicle drives through another one. GAME_URL and CHROME_PATH as usual.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
const sides=()=>{
 const {cos,PI}=Math,wrong=[]
 const check=(name,p,yaw)=>{
  const s=q.nearest({...p,deck:p.deck||null}).s,along=cos(yaw-s.yaw),side=((p.z-s.z)*s.dx-(p.x-s.x)*s.dz)*Math.sign(along)
  if(s.flow?along<0:side<-.3)wrong.push(name)
 }
 let flips=0
 for(const [name,p] of q.starts){
  check(name,p,p.yaw)
  // Null means there is no legal lane that way, and the menu hides Flip.
  const back=q.laneFacing(p,p.yaw+PI)
  if(back){flips++;check(name+' flipped',back,back.yaw);if(cos(back.yaw-p.yaw)>-.75)wrong.push(name+' did not turn round')}
 }
 return {wrong,flips}
}
const routes=()=>{
 // Sample whole-city routes. Only a dead end may leave the wrong way.
 const near=q.nodes.filter(n=>n.main&&n.links.length>2);let n=7,wrong=0,total=0
 const rnd=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
 for(let i=0;i<150;i++){
  const a=near[rnd()*near.length|0],b=near[rnd()*near.length|0]
  if(q.dist(a,b)>1500)continue
  const r=q.route(a,b)
  for(let j=1;j<r.length;j++){
   const s=r[j-1].links.find(s=>s.a===r[j]||s.b===r[j])
   total+=s.l;if(s.flow&&s.b===r[j-1]&&(s.fw||s.bridge))wrong+=s.l
  }
 }
 return {total:Math.round(total),wrong:Math.round(wrong)}
}
const chase=async ({start,phase})=>{
 const {G,player:p,ctx,cops,returning,squad,police}=q,{sin,cos,abs,min,max,hypot,PI}=Math
 const feats=scoot.features,cars=feats.find(f=>f.name==='cars'),more=dt=>{for(const f of feats)f.step?.(dt,ctx)}
 const wait=async()=>{for(let i=0;i<900&&!ctx.world.settled(p.x,p.z,130);i++){ctx.world.update(p.x,p.z);ctx.world.settle(30);await new Promise(r=>setTimeout(r,12))}}
 scoot.freeze=true;ctx.warm.holds=()=>false
 if(phase!=null){
  ctx.time=phase
  let seed=722
  Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 }
 q.clearCops();police.reset();q.place(q.starts[start][1],false);await wait();cars.frame(.03,ctx);cars.traffic.manage()
 q.resetActors();q.pickMeet(false);G.started=true;G.collisionTime=1e9
 let s=q.nearest(p).s,dir=cos(p.yaw-s.yaw)>0?1:-1,d=(p.x-s.x)*s.dx+(p.z-s.z)*s.dz
 const boxes=()=>{
  const out=[],add=(kind,x,y,z,f,g,l,w)=>{if(hypot(x-p.x,z-p.z)<100)out.push({kind,x,y,z,f,g,l,w})}
  for(const c of cars.traffic.cars)if(c.here>.5&&!c.flex)add('car',c.x,c.y,c.z,sin(c.yaw),cos(c.yaw),c.len/2,c.wide/2)
  for(const c of ctx.traffic.trams)add('tram',c.x,c.y??p.y,c.z,c.sy,c.cy,c.len/2,c.wide/2)
  for(const c of ctx.freewayCars())add('car',c.x,c.y,c.z,sin(c.yaw),cos(c.yaw),c.len/2,c.wide/2)
  for(const u of [...cops,...returning,...police.wrecks,...police.barricade])add('patrol',u.x,u.y,u.z,sin(u.yaw),-cos(u.yaw),2.575,1.02)
  return out
 }
 const overlap=(a,b)=>{
  const x=b.x-a.x,z=b.z-a.z;if(abs(a.y-b.y)>1.8)return 0
  let m=9;for(const [u,v] of [[a.f,a.g],[-a.g,a.f],[b.f,b.g],[-b.g,b.f]]){const r=c=>c.l*abs(c.f*u+c.g*v)+c.w*abs(c.g*u-c.f*v);m=min(m,r(a)+r(b)-abs(x*u+z*v))}
  return max(0,m)
 }
 let frames=0,through=0,deepest=0,broken=0,offDeck=0
 for(let i=0;i<20*30;i++){
  q.wanted.heat=90;ctx.time+=1/30
  for(let k=0;k<4;k++){
   d+=dir*13/120
   if(d<0||d>s.l){
    const n=d<0?s.a:s.b,yaw=s.yaw+(dir<0?PI:0),turn=l=>cos((l.a===n?l.yaw:l.yaw+PI)-yaw)
    const next=n.links.filter(l=>l!==s&&l.main&&!l.closed&&l.r>1.8&&(!l.flow||l.a===n)&&!l.e.tunnel).sort((a,b)=>turn(b)-turn(a))[0]
    if(next){s=next;dir=s.a===n?1:-1;d=dir>0?0:s.l}else{dir*=-1;d=max(0,min(s.l,d))}
   }
   const o=q.on(s,d,dir*min(1.7,s.r*.35));Object.assign(p,{x:o.x,z:o.z,deck:o.deck||null,yaw:s.yaw+(dir<0?PI:0),v:13,air:false,lift:0});p.y=q.ground(p.x,p.z)
   G.elapsed+=1/120;G.clock+=1/120;G.currentQ=null;q.race.step(1/120);q.stepActors(1/120);q.sync();more(1/120)
  }
  if(G.mode!=='ride')G.mode='ride'
  G.camera.position.set(p.x-6*sin(p.yaw),p.y+2.6,p.z+6*cos(p.yaw));G.camera.lookAt(p.x,p.y+1,p.z);G.camera.updateMatrixWorld()
  cars.frame(1/30,ctx);if(i%15===0)await wait()
  for(const c of cars.traffic.cars)if(!Number.isFinite(c.x+c.z+c.speed))broken++
  const all=boxes()
  for(const a of all)if(a.kind==='patrol')for(const b of all)if(b.kind!=='patrol'){const m=overlap(a,b);if(m>.6)through++;deepest=max(deepest,m)}
  for(const a of [...cops,...squad.filter(a=>a.root.visible)])if(a.deck&&q.nearest({x:a.x,z:a.z,deck:a.deck}).d>.1)offDeck++
  frames++
 }
 return {start:q.starts[start][0],frames,through,deepest:+deepest.toFixed(2),broken,offDeck}
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=metal','--ignore-gpu-blocklist']})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:760}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'#inspect',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
  await page.keyboard.press('Enter');await page.waitForTimeout(600);await page.keyboard.press('Escape');await page.waitForTimeout(450)
  await page.keyboard.press('g');await page.waitForTimeout(500);await page.keyboard.press('Enter')
  await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending,null,{timeout:30000})
  const lanes=await page.evaluate(sides);console.log(lanes)
  assert.deepEqual(lanes.wrong,[]);assert(lanes.flips>=14)
  const paths=await page.evaluate(routes);console.log(paths)
  assert(paths.wrong<paths.total*.01,'guided against freeway traffic')
  // Use a fresh browser session for the optional sweep. Each run starts
  // at a different traffic time and follows the same Bay Bridge route.
  // Revisit the traffic times at which a queue reached a parked cruiser
  // and a patrol encountered a tram beyond the rider's collision range.
  const cases=process.env.REPLAY_TRAFFIC==='1'
   ?Array.from({length:12},(_,i)=>({start:[0,2,5,7][i%4],phase:2.156+20*i}))
   :process.env.REPLAY_BRIDGE==='1'
   ?Array.from({length:12},(_,i)=>({start:2,phase:4*(i+1)}))
   :[0,2,5,7].map(start=>({start}))
  for(const scenario of cases){
   const r=await page.evaluate(chase,scenario)
   console.log({...scenario,...r})
   assert.equal(r.broken,0);assert.equal(r.offDeck,0)
   assert(r.through<r.frames*.03,'patrols drive through traffic')
  }
  assert.deepEqual(errors,[])
  console.log('Starts, routes and a crowded chase make sense')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
