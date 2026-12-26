// Drive a predictable route through the loaded Mission street grid. The
// rider holds a fixed pace so the real dispatch and steering are repeatable.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{let seed=1763;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)})
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:48863/')+'#inspect')
  await p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending,null,{timeout:60000})
  await p.click('#startGame');await p.keyboard.press('Escape');await p.click('#hooligan')
  await p.click('#startList button:nth-child(13)');await p.click('#crewHere')
  await p.waitForFunction(()=>q.state.mode==='ride'&&!q.pending&&q.ctx.world.settled(q.player.x,q.player.z,90),null,{timeout:60000})
  // Keep two cars well behind on the same street. First give the rider a
  // clean lead, then let two units catch up. Check slot reuse and cooldown.
  const rotation=await p.evaluate(()=>{
   scoot.freeze=true
   const {player,G,police,wanted,cops}=q,origin={...player},dt=1/60
   q.clearCops();police.reset();G.started=true;G.elapsed=40;player.v=17
   // Suppress unrelated traffic impacts only for this fixed formation.
   const traffic=q.ctx.traffic.cars.splice(0)
   const f=Math.sin(player.yaw),g=-Math.cos(player.yaw)
   const track=(u,d)=>{
    const x=origin.x-f*d,z=origin.z-g*d
    Object.assign(u,{x,z,y:q.ground(x,z),yaw:origin.yaw,v:17,side:0,rate:0})
   }
   for(let i=0;i<4;i++){
    const u=police.car.fresh(q.actor('cop',G.nextPatrol++))
    track(u,75+i*9)
    G.scene.add(u.root);u.root.visible=true
    Object.assign(u,{slot:i,seen:true,job:'tail',age:8,t:0,rest:50,repath:0,path:[],flank:0,returning:false})
    cops.push(u);q.showActor(u)
   }
   const initial=cops.slice(),swaps=[]
   police.startGetaway()
   let clear=false
   for(let i=0;i<60*13;i++){
    const t=i*dt
    // A controlled gap lets the test isolate dispatch from driver errors.
    for(let k=0;k<4;k++){
     if(cops.includes(initial[k]))track(initial[k],k<2&&t>=3?11+k*10:75+k*9)
    }
    const old=cops.slice(),before=old.map(u=>({range:q.dist(u,player),inView:q.inCamera(u),age:u.age}))
    G.elapsed+=dt;G.clock+=dt;police.step(dt)
    if(i===170)clear=wanted.clearLead
    old.forEach((u,k)=>{
     if(cops.length===old.length&&!cops.includes(u)&&!old.includes(cops[k]))swaps.push({t,slot:k,old:before[k],range:q.dist(cops[k],player),count:cops.length})
    })
    if(swaps.length===2)break
   }
   q.clearCops();police.reset();q.place(origin,false)
   q.ctx.traffic.cars.push(...traffic)
   return {swaps,clear}
  })
  console.log('Handoffs',rotation)
  const run=await p.evaluate(()=>{
   scoot.freeze=true
   const {player,G,police,wanted,cops}=q,origin={...player},speed=19,dt=1/60
   q.clearCops();police.reset();G.started=true;G.elapsed=90;player.v=speed
   q.race.startFinale();police.startGetaway()
   const arrivals=[],limits=[],peak=[0,0,0]
   for(let i=0;i<60*24;i++){
    const t=i*dt
    if(i%6===0)q.place(q.patrol.project(origin,speed*t),false)
    else {player.x+=Math.sin(player.yaw)*speed*dt;player.z-=Math.cos(player.yaw)*speed*dt}
    player.v=speed
    G.elapsed+=dt;G.clock+=dt;police.step(dt)
    const cap=police.limit(wanted.level)
    if(limits.at(-1)?.cap!==cap)limits.push({t,cap})
    if(cops.length>cap)throw Error('over capacity')
    peak[wanted.backup]=Math.max(peak[wanted.backup],cops.length)
    for(const u of cops)if(u.age<dt*1.5){
     const ahead=(u.x-player.x)*Math.sin(player.yaw)-(u.z-player.z)*Math.cos(player.yaw)
     arrivals.push([+t.toFixed(2),q.nearest(u).s.n,Math.round(ahead),Math.round(q.dist(u,player)),wanted.searching])
    }
    if(!wanted.active)break
   }
   return {arrivals,limits,peak}
  })
  console.log(run)
  // The rider, patrols and street should keep the same 120 Hz simulation
  // clock through every chase reward and through the initial fall.
  const timing=await p.evaluate(()=>{
   const {G,player,streetEvents,police}=q
   q.clearCops();police.reset();q.crash.reset()
   G.started=true;player.v=14
   const results=[]
   for(const trigger of [
    ()=>streetEvents.threaded(),
    ()=>streetEvents.dodge(player,'bump'),
    ()=>streetEvents.wreck({...player},true),
    ()=>q.crash.throwRider('Wipeout',{x:2,z:5,hard:8})
   ]){
    trigger()
    const before=G.elapsed
    let steps=0
    q.frame(1/30,()=>steps++,true)
    results.push([steps,Math.round((G.elapsed-before)*120)])
   }
   return results
  })
  assert.deepEqual(timing,[[4,4],[4,4],[4,4],[4,4]])
  assert.deepEqual(errors,[])
  assert(rotation.clear)
  assert.equal(rotation.swaps.length,2)
  const [first,second]=rotation.swaps
  assert(first.t>=4.5&&first.count===4&&second.t-first.t>=4.99)
  // Wrecks compact the slot array. Test each retiring car directly.
  assert(rotation.swaps.every(e=>e.old.range>70&&!e.old.inView&&e.old.age>=4))
  assert(rotation.swaps.every(e=>e.range>45))
  assert.deepEqual(run.peak,[4,5,6])
  assert(run.arrivals.every(([,road,ahead,range,search])=>range>=29&&!search))
  assert(run.arrivals.some(([,road,ahead])=>ahead>15))
  assert(new Set(run.arrivals.map(a=>a[1])).size>=2)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
