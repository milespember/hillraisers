const {chromium}=require('playwright'),assert=require('node:assert/strict'),errors=[];
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try{
const p=await b.newPage({viewport:{width:1360,height:850}});p.on('pageerror',e=>errors.push(e.stack.slice(0,220)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,142))})
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:55000})
const shot=name=>p.screenshot({path:name+'.jpg',quality:92})
await p.goto((process.env.GAME_URL||process.env.URL||'http://127.0.0.1:8642/')+'#inspect');await ready();await p.click('#startGame');await p.keyboard.press('Escape')
await p.keyboard.press('t')
await p.getByRole('button',{name:/Dune Hopper/i}).click()
await p.waitForTimeout(520);await shot("dune-map");await p.click('#rideHere');await ready()
assert.equal(await p.evaluate(()=>q.tt.course.name),'Dune Hopper')
await p.evaluate(()=>{
 scoot.freeze=true
 // The pilot can only press W, A, S and D. Simulate 120 Hz physics
 // at 30 Hz input resolution, including the actual steering inertia.
 window.pilot=meters=>{
  const t=q.tt,c=t.course,p=q.player,k=q.keys
  let before=t.index,log=[],touch=p.touch
  k.KeyW=true;t.count=Math.min(.001,t.count)
  for(let i=0;i<620&&q.state.mode==='ride';i++){
   let d=0,err=1e6,offset=0
   for(const l of c.legs){
    if(l.d<(c.gates[t.index-1]?.d||0)-18||l.d>c.gates[t.index].d+16)continue
    const dx=p.x-l.a.x,dz=p.z-l.a.z
    const u=Math.max(0,Math.min(l.s.l,(dx*l.s.dx+dz*l.s.dz)*l.sign))
    const e=Math.hypot(dx-u*l.s.dx*l.sign,dz-u*l.s.dz*l.sign)
    if(e<err){err=e;d=l.d+u;offset=(dz*l.s.dx-dx*l.s.dz)*l.sign}
   }
   let limit=42
   for(let a=0;a<185;a+=4){
    const wide=6
    const delta=c.at(d+a+wide).yaw-c.at(d+a-wide).yaw
    const curvature=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/(2*wide)
    if(curvature<.003)continue
    const corner=Math.sqrt(5.6/curvature)
    limit=Math.min(limit,Math.sqrt(corner**2+Math.max(0,a-6)*11.5))
   }
   k.KeyW=p.v<limit-.15;k.KeyS=p.v>limit+.36
   const desired=c.at(Math.min(c.distance,d+Math.max(3,p.v*.41))).yaw+Math.max(-.18,Math.min(.18,-offset/Math.max(5,p.v*.55)))
   const yaw=p.yaw+p.slip-1.8*p.lean/Math.max(8,p.v)
   const delta=Math.atan2(Math.sin(desired-yaw),Math.cos(desired-yaw))
   k.KeyA=delta<-.008;k.KeyD=delta>.008
   if(before!==t.index||p.touch!==touch||q.state.crashTimer||i===619||d>=meters){
    log.push([t.index,Math.round(d),+offset.toFixed(2),Math.round(p.v*2.237),t.hits,t.reward,+q.state.elapsed.toFixed(2),+(p.touch?.distance||0).toFixed(2),q.state.crashTimer])
    before=t.index;touch=p.touch
   }
   if(q.state.crashTimer||d>=meters||d>c.gates[t.index].d+10)break
   q.frame(1/30,()=>{},true)
  }
  return {log,mode:q.state.mode,net:q.state.elapsed-t.saved,saved:t.saved,hits:t.hits,chain:t.bestChain}
 }
})
// Give the city streamer time to catch up between blocks of simulated input.
let best,peak=0
for(const target of [67,180,230,310,420,530,640,750,860,970,1100,1220,1330,1460,1580,1700,1810,1960,1992,2020,2140,2260,2350,2450,2570,2680,2800,2920,3040,3240]){
 const ride=await p.evaluate(m=>pilot(m),target)
 peak=Math.max(peak,...ride.log.map(row=>row[3]))
 console.log(JSON.stringify(ride))
 if(ride.mode==='ride'){
  await p.evaluate(()=>q.ctx.world.update(q.player.x,q.player.z))
  await p.waitForFunction(()=>q.ctx.world.settled(q.player.x,q.player.z,135,false))
  await p.waitForTimeout(150)
  if([67,180,230,310,1810,1960,1992,2350].includes(target)||ride.log.at(-1)?.[1]<target-2)await shot('beach'+target)
 }
 if(ride.mode==="ride" && (ride.log.at(-1)?.[1]<target-2 || ride.log.at(-1)?.[8]))break
 best=ride
 if(ride.mode==='results')break
}
assert.equal(best.mode,'results')
assert(peak>85,'Sprint gearing too slow')
assert.equal(best.hits,9)
assert.equal(best.chain,9)
assert.equal(await p.innerText('#finishMedal'),'GOLD')
assert.deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
