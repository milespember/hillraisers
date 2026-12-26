const {chromium}=require('playwright'),assert=require('node:assert/strict'),errors=[];
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try{
const p=await b.newPage({viewport:{width:1360,height:850}});p.on('pageerror',e=>errors.push(e.stack.slice(0,220)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,142))})
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:55000})
const shot=name=>p.screenshot({path:name+'.jpg',quality:92})
await p.goto((process.env.GAME_URL||process.env.URL||'http://127.0.0.1:8642/')+'#inspect');await ready();await p.click('#startGame');await p.keyboard.press('Escape')
// Check the stacked sections at metre intervals, including the bends.
// A rider on the lower surface must stay there beneath the upper one.
assert(await p.evaluate(()=>{
 const g=q.ctx.graph
 for(const [bottom,top] of [[8157,5699],[17252,3891]]){
  const lo=g.edges[bottom],hi=g.edges[top]
  for(let s=0;s<lo.len;s++){
   const {x,z}=g.along(lo,s),hit=g.on(hi,x,z)
   const y=g.level(lo,s),roof=g.level(hi,hit.s)
   if(hit.dist>.01||roof-y<8.3)return false
   // At a join the adjacent ramp can supply the same floor for 3 m.
   const floor=g.deck(x,z,y),ceiling=g.deck(x,z,roof)
   if(!floor||!ceiling||Math.abs(floor.y-y)>.05||Math.abs(ceiling.y-roof)>.05)return false
   if(s>3&&s<lo.len-3&&(floor.edge!==lo||ceiling.edge!==hi))return false
  }
 }
 return true
}),'misaligned or disconnected freeway decks')
// The Hooligan start points into San Francisco. The northbound deck is
// closer to the map pin, but rotating the bike there puts it in traffic.
assert(await p.evaluate(()=>{
 const [,start]=q.starts.find(([name])=>name==='Golden Gate')
 const {s,x,z}=q.nearest(start)
 return s.n==='Golden Gate Bridge'&&s.flow===1&&s.dz>.95&&
  Math.cos(start.yaw-s.yaw)>.999&&Math.hypot(x-start.x,z-start.z)<.1
}),'Golden Gate must start in the center lane of the southbound deck')
await p.keyboard.press('t');await p.getByRole('button',{name:/Golden Gate Rush/}).click();await p.waitForTimeout(500);await shot('picker')
await p.keyboard.press('Enter');await ready();await shot('countdown')
assert.equal(await p.evaluate(()=>q.tt?.course.name),'Golden Gate Rush')
console.table(await p.evaluate(()=>q.library.map(c=>{
 const m=[0,...c.gates.filter(g=>g.skill).map(g=>g.d),...c.cues.map(t=>t.d),c.distance].sort((a,b)=>a-b);
 return {course:c.name,bends:c.bends.length,maxGap:Math.round(Math.max(...m.slice(1).map((d,i)=>d-m[i]))),minGate:Math.round(Math.min(...c.gates.slice(1).map((g,i)=>g.d-c.gates[i].d))),goal:c.gold}
})))
await p.evaluate(()=>{
 scoot.freeze=true
 // The pilot can only press W, A and D. Simulate 120 Hz physics
 // at 30 Hz input resolution, including the actual steering inertia.
 window.pilot=(meters,steer=true)=>{
  const t=q.tt,c=t.course,p=q.player,k=q.keys
  let before=t.index,log=[],touch=p.touch
  k.KeyW=true;t.count=Math.min(.001,t.count)
  for(let i=0;i<4800&&q.state.mode==='ride';i++){
   let d=0,err=1e6,offset=0
   for(const l of c.legs){
    const dx=p.x-l.a.x,dz=p.z-l.a.z
    const u=Math.max(0,Math.min(l.s.l,(dx*l.s.dx+dz*l.s.dz)*l.sign))
    const e=Math.hypot(dx-u*l.s.dx*l.sign,dz-u*l.s.dz*l.sign)
    if(e<err){err=e;d=l.d+u;offset=(dz*l.s.dx-dx*l.s.dz)*l.sign}
   }
   const g=c.gates[t.index],side=steer?g.skill?.side||0:0
   const desired=c.at(Math.min(c.distance,d+Math.max(3,p.v*.33))).yaw+Math.max(-.18,Math.min(.18,(side-offset)/Math.max(10,p.v*.70)))
   const yaw=p.yaw+p.slip-1.8*p.lean/Math.max(8,p.v)
   const delta=Math.atan2(Math.sin(desired-yaw),Math.cos(desired-yaw))
   k.KeyA=delta<-.008;k.KeyD=delta>.008
   if(before!==t.index||p.touch!==touch||q.state.crashTimer||i===4799||d>=meters){
    log.push([t.index,Math.round(d),+offset.toFixed(2),Math.round(p.v*2.237),t.hits,t.reward,+q.state.elapsed.toFixed(2),+(p.touch?.distance||0).toFixed(2),q.state.crashTimer])
    before=t.index;touch=p.touch
   }
   if(q.state.crashTimer||d>=meters)break
   q.frame(1/30,()=>{},true)
  }
  return {log,mode:q.state.mode,net:q.state.elapsed-t.saved,saved:t.saved,hits:t.hits,chain:t.bestChain}
 }
})
let best
for(const target of [65,125,437,516,573,712,728,1020,1430,2162,2450]){
 const ride=await p.evaluate(m=>pilot(m),target)
 console.log(JSON.stringify(ride))
 await p.waitForTimeout(280);await shot('run'+target)
 if(target===125){
  await p.keyboard.down('b')
  const count=await p.evaluate(()=>{q.frame(1/30,()=>{},true);const m=q.ctx.scene.getObjectByName('Passed trial gates');return m?.visible?m.count:0})
  await p.waitForTimeout(220);await shot('lookBack');await p.keyboard.up('b')
  assert.equal(count,6)
  assert(await p.evaluate(()=>document.body.classList.contains('riding')))
 }
 assert(!ride.log.at(-1)?.[8]);best=ride
}
assert.equal(best.mode,'results')
assert.equal(best.hits,21)
assert.equal(best.chain,21)
assert.equal(best.saved,33.75)
assert.equal(await p.innerText('#finishMedal'),'GOLD')
const retry=async()=>{
 await p.evaluate(()=>scoot.freeze=false);await p.keyboard.press('Enter');await ready()
 await p.evaluate(()=>scoot.freeze=true)
 assert(await p.evaluate(()=>q.tt.index===0&&!q.tt.saved&&!q.tt.hits&&!q.tt.chain&&q.tt.count>0))
}
await retry()
const straight=await p.evaluate(()=>pilot(2400,false))
console.log('Center only',straight.hits,straight.net)
assert.equal(straight.mode,'results')
assert(straight.net>best.net+20)
assert(straight.log.filter(a=>a[5]==='Slow strip').length>=6)
await retry()
const checkpoint=await p.evaluate(()=>pilot(306))
assert.equal(checkpoint.chain,3)
await p.keyboard.press('r');await p.evaluate(()=>scoot.freeze=false);await ready()
assert(await p.evaluate(saved=>q.tt.respawns===1&&q.tt.index===3&&q.tt.saved===saved&&!q.tt.chain&&q.state.elapsed>14&&q.dist(q.player,q.tt.course.gates[2])<5,checkpoint.saved))
await p.evaluate(()=>scoot.freeze=true)
const end=await p.evaluate(()=>pilot(2400))
assert.equal(end.mode,'results')
await p.evaluate(()=>scoot.freeze=false);await p.keyboard.press('n');await ready()
assert(await p.evaluate(()=>q.tt.course.id===1&&!q.tt.saved&&!q.ctx.bridgeRace&&!q.marks.some(m=>m.deck&&m.mesh.visible)))
console.log('Retry, missed lines, slalom penalties, gate recovery and next course passed',errors)
assert.equal(errors.length,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
