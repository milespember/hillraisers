const base=process.env.GAME_URL||'http://127.0.0.1:8642/';
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(base+'#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await click('hooligan');await key('Enter');await p.waitForFunction(()=>q.state.mode==='ride'&&!q.pending)
await p.evaluate(()=>{
 scoot.freeze=true
 window.startLane={...q.player}
 window.go=(t,live=false)=>{
  for(let i=0;i<Math.round(30*t)&&q.state.mode==='ride';i++){
   q.frame(1/30,dt=>{if(live){q.ctx.time+=dt;for(const f of scoot.features)f.step?.(dt,q.ctx)}},true)
  }
 }
 window.show=()=>[q.state.elapsed.toFixed(2),q.state.level,q.state.searching,q.state.bust,q.cops.map(a=>[a.job,a.seen,q.dist(q.player,a).toFixed(1),a.v.toFixed(1),a.rate.toFixed(1)]),document.getElementById('tail').textContent]
 q.keys.ShiftLeft=q.keys.KeyA=true
 // Sustained donuts earn about 3.85 heat per second before dispatch. Dispatch starts at 50.
 for(let i=0;i<220&&!q.state.level;i++)go(.1)
 if(!q.state.level)throw Error('Dispatch threshold not reached: '+q.state.heat)
 delete q.keys.ShiftLeft;delete q.keys.KeyA
 q.place(startLane,false)
 for(let i=0;i<150&&!q.cops.length;i++)go(.1)
})
console.log('Dispatched',await p.evaluate(()=>show()))
assert(await p.evaluate(()=>!!q.cops.length))
console.log('Approach',await p.evaluate(()=>{
 const result=[]
 for(let i=0;i<15;i++){
  go(.3,true);result.push(show())
  if(q.state.bust||q.cops.some(a=>q.dist(q.player,a)<25))break
 }
 return result.filter((_,i)=>!(i%3)||i===result.length-1)
}))
await shot('unitForward')
await p.keyboard.down('b');await p.evaluate(()=>go(.15,true));await shot('unitBehind');await p.keyboard.up('b')
const ride=await p.evaluate(()=>{
 const a=q.cops[0],pos={x:a.x,z:a.z},r=[]
 q.keys.KeyW=true
 for(let i=0;i<14;i++){
  go(.25,true)
  if(q.dist(pos,a)>8.5)throw Error('Patrol jumped more than 8.5 m in .25 s')
  pos.x=a.x;pos.z=a.z
  if(i%3===0)r.push(show())
 }
 delete q.keys.KeyW
 return {r,traffic:q.ctx.traffic.cars.length,player:q.player.v}
})
console.log('Riding with live traffic',ride)
assert(ride.traffic>0)
assert(ride.r.every(frame=>frame[3]===0),'Arrest started while the rider pulled away')
await shot('unitMoving')
const dodge=await p.evaluate(()=>{
 scoot.freeze=true
 const u=q.cops[0],a=q.player
 // Find enough clear road to measure the miss without hitting traffic.
 const road=q.roads.find(s=>s.main&&!s.bridge&&!s.closed&&s.l>36&&s.r>4&&q.dist(s,a)<300&&
  Array.from({length:16},(_,i)=>q.on(s,2+i*2)).every(t=>t.y>1&&!q.ctx.world.collide(t.x,t.z,1.9,t.y).hit&&
   [...q.cops,...q.squad].every(b=>q.dist(t,b)>7)))
 if(!road)throw Error('No clear road')
 const yaw=road.yaw
 q.police.car.fresh(u)
 Object.assign(u,q.on(road,6),{v:22,job:'bump',line:{...q.on(road,13),v:19},seen:true})
 Object.assign(a,q.on(road,13,4),{v:19,yaw:yaw+Math.PI/2})
 q.police.step(1/120)
 const hold=u.runOut,x=u.x,z=u.z,job=u.job
 for(let i=0;i<36;i++)q.police.step(1/120)
 const distance=Math.hypot(u.x-x,u.z-z),remaining=u.runOut
 for(let i=0;i<100;i++)q.police.step(1/120)
 return {job,hold,distance,remaining,after:u.job,final:u.runOut}
})
console.log('Missed ram',dodge)
assert(dodge.job==='recover'&&dodge.hold>.4&&dodge.remaining>0&&dodge.distance>5&&dodge.after!=='recover'&&dodge.final===0)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

