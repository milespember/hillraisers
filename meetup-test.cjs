const {chromium}=require('playwright');
const url=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(url+'#inspect');
const assert=require('node:assert/strict')
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.waitForFunction(()=>q.radio.played>0)
await p.evaluate(()=>{
 scoot.freeze=true
 const arrive=q.race.arrive
 window.finishes=[]
 q.race.arrive=()=>{
  const multiplier=q.race.multiplier(),r=arrive()
  if(r)finishes.push({...r,multiplier})
  return r
 }
 window.run=n=>{while(n--)q.frame(1/30,()=>{},true)}
 q.keys.KeyW=true
 q.ctx.traffic.cars.splice(0)
 run(52)
})
const launch=await p.evaluate(()=>[q.meet.name,q.meet.gate,q.race.stage,hint.textContent,hint.hidden,getComputedStyle(hint).display,q.state.elapsed])
console.log('Launch',launch)
assert(launch[1]&&launch[2]===1)
assert.deepEqual(launch.slice(3,6),['Space to wheelie',false,'block'])
await shot('startHint')
for(let stage=1;stage<=5;stage++){
 const gate=stage%2===1
 const dest=await p.evaluate(()=>{
  q.G.keys={}
  const m=q.meet
  const {dx,dz}=m.gate||{dx:0,dz:-1}
  window.spot=d=>({x:m.x-d*dx,z:m.z-d*dz,yaw:Math.atan2(dx,-dz)})
  q.place(spot(m.gate?25:0))
  scoot.freeze=false
  return [q.race.stage,m.name,m.brief.name,m.incoming?.l,!!m.gate]
 })
 console.log('Stage',dest)
 assert.equal(dest[0],stage)
 assert.equal(dest[4],gate)
 await ready()
 const before=await p.evaluate(gate=>{
  scoot.freeze=true
  q.ctx.traffic.cars.splice(0)
  q.clearCops()
  q.G.flash=0;q.G.started=true
  q.place(spot(gate?25:0),false)
  q.navigate();run(4)
  return [ringTitle.textContent,ringMove.textContent,ringTask.hidden,q.meet.inside,q.G.waypoint.visible,q.state.crashTimer]
 },gate)
 console.log('Objective',before)
 if(stage<3)await shot('stage'+stage)
 assert.equal(before[2],false)
 assert(before[4])
 if(gate){
  assert.equal(before[0],'Ride through the gate')
  assert.match(before[1],/^Wheelie bonus \+\d+ rep · Space$/)
 }else{
  assert.equal(before[0],'Do one full donut')
  assert.equal(before[1],'Hold Shift + ← or → to donut')
 }
 const start=await p.evaluate(({gate,stage})=>{
  if(gate){
   q.place(spot(10),false);q.player.v=13;q.keys.KeyW=true;q.keys.Space=stage===3
  }else{
   q.keys.ShiftLeft=true;q.keys.ArrowLeft=true
  }
  run(gate?17:46)
  return [q.meet.progress,q.player.wheel,q.player.twist,q.state.crashTimer]
 },{gate,stage})
 console.log('Trick',start)
 assert(gate?(stage===3?start[1]>=.39:start[1]===0):start[0]>0&&start[0]<1)
 if(stage===2)await shot('donut')
 const result=await p.evaluate(stage=>{
  for(let i=0;i<95&&q.state.meetCount<stage;i++)run(1)
  q.G.keys={}
  return [q.state.meetCount,q.race.stage,q.race.finale,q.state.rep,q.state.crashTimer,q.player.wheel,q.player.twist]
 },stage)
 console.log('Cleared',result)
 assert.equal(result[0],stage)
 const finish=await p.evaluate(()=>finishes.at(-1))
 const {place,pay,bonus,multiplier}=finish
 console.log('Payout',finish)
 assert.equal(bonus,stage===3?200*multiplier:0)
 assert.equal(pay,([600,360,220,120,60][place-1]+(gate?350:450))*multiplier+bonus)
 assert.equal(await p.evaluate(()=>finishes.length),stage)
 if(stage===3)await shot('wheelieBonus')
 assert.equal(result[2],stage===5)
}
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
