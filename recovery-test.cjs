const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await key('w');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=sec=>{for(let i=0;i<Math.round(sec*120);i++)q.step(1/120)}
 window.bike=q.player;window.w=q.ctx.world
 window.offset=(a,d,l=0)=>({x:a.x+Math.sin(a.yaw)*d+Math.cos(a.yaw)*l,z:a.z-Math.cos(a.yaw)*d+Math.sin(a.yaw)*l,y:a.y,yaw:a.yaw})
 window.atBike=()=>({...offset(bike,0),deck:bike.deck})
 window.occupied=()=>[-.73,0,.73].some(d=>{const {x,z}=offset(bike,d);return w.collide(x,z,.32,bike.y).hit})
 window.mock=(a,kind='car',r=.99)=>{let o={...a,kind,r};w.moving.add(o);return o}
 q.keys.KeyW=true; run(.1); delete q.keys.KeyW; bike.v=0;run(1.5)
 window.impact=()=>{
  const car=mock(offset(bike,3.5))
  bike.v=11;run(.23)
  if(!q.state.crashTimer)throw Error('missed collision')
  w.moving.delete(car)
  const s=q.nearest(bike).s
  const d=(bike.x-s.x)*s.dx+(bike.z-s.z)*s.dz
  const here=q.on(s,d,2.26)
  const obstacles=[-1.35,0,1.35].map(o=>mock(offset(here,o)))
  for(let i=0;i<620&&q.state.crashTimer&&!q.pending;i++)q.step(1/120)
  const blocked=occupied(),before=atBike()
  q.keys.KeyW=true;run(1);delete q.keys.KeyW
  const speed=bike.v, travel=q.dist(bike,before)
  obstacles.forEach(o=>w.moving.delete(o))
  return {blocked,travel,speed,crash:q.state.crashTimer}
 }
})
const result=await p.evaluate(()=>impact())
console.log('impact',result)
assert(!result.blocked&&result.travel>1&&result.speed>2&&!result.crash)
const cases=await p.evaluate(()=>{
 q.place(q.starts[0][1],false);q.recovery.reset()
 const a=atBike(),stats={}
 const measure=()=>[occupied(),+q.state.crashTimer.toFixed(2),+bike.v.toFixed(2),+q.dist(a,bike).toFixed(2)]
 q.place(a,false)
 const pin=mock(offset(bike,0),'streetcar',1.22)
 q.keys.KeyW=true;run(1.8);delete q.keys.KeyW;stats.pinned=measure();w.moving.delete(pin)
 q.place(a,false);const post=mock(offset(bike,2),'pole',.4)
 q.keys.KeyW=true;run(1.6);delete q.keys.KeyW;stats.stopped=measure()
 q.keys.KeyS=true;run(1.1);delete q.keys.KeyS;stats.back=measure()
 w.moving.delete(post)
 q.place(a,false)
 const bumper=mock(offset(bike,2.22,.35))
 q.keys.ShiftLeft=true;q.keys.KeyD=true;run(1.6)
 delete q.keys.ShiftLeft;delete q.keys.KeyD
 stats.spinStop=measure()
 q.keys.KeyS=true;run(1.2);delete q.keys.KeyS
 stats.spinReverse=measure();w.moving.delete(bumper)
 q.place(a,false);const ped=mock(offset(bike,3),'person',.32)
 bike.v=8;run(.4);stats.ped=measure();w.moving.delete(ped)
 q.place(a,false);const under=mock(offset(bike,1));under.ref={y:bike.y-9};delete under.y
 q.keys.KeyW=true;run(1);delete q.keys.KeyW;stats.lower=measure();w.moving.delete(under)
 q.place(a,false)
 return stats
})
console.log('interaction',cases)
assert(!cases.pinned[0]&&cases.pinned[1]===0&&cases.pinned[2]>2)
assert(cases.stopped[2]===0&&cases.back[2]<-1)
assert(!cases.spinStop[0]&&!cases.spinStop[1]&&cases.spinStop[2]===0&&cases.spinReverse[2]<-1)
assert(!cases.ped[1]&&!cases.ped[2]&&!cases.ped[0])
assert(cases.lower[2]>2)
// The lane is still occupied when the recovery timer expires. Do not
// remove the vehicles or press a key to let the player get up.
const blocked=await p.evaluate(()=>{
 const cars=q.ctx.traffic.cars,a=atBike(),saved=cars.splice(0)
 for(let k=-10;k<=10;k++)for(const side of [-4,0,4]){
  const pos=offset(a,5*k,side)
  cars.push({...pos,yaw:Math.PI-a.yaw,speed:0,len:5,wide:4})
 }
 q.crash.throwRider('Traffic collision',{x:0,z:0,hard:12})
 const d=q.G.downed
 while(q.G.downed&&d.t<5.2)q.crash.step(1/120)
 const dx=bike.x-a.x,dz=bike.z-a.z
 const cross=Math.abs(dx*Math.cos(a.yaw)+dz*Math.sin(a.yaw))
 const along=Math.abs(dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw))
 cars.splice(0,cars.length,...saved)
 return {along,cross,elapsed:d.t,remounted:!q.state.crashTimer,free:!occupied()}
})
console.log('Blocked lanes',blocked)
assert(blocked.remounted&&blocked.free&&(blocked.along>52||blocked.cross>6))
assert(blocked.elapsed<3.1)
const fails=[]
for(const i of [0,2,5,9,1,6,7,10,11,12,13,3,4,8]){
 await p.evaluate(i=>{scoot.freeze=false;q.place(q.starts[i][1])},i);await ready()
 const scene=await p.evaluate(i=>{
  scoot.freeze=true;q.recovery.reset()
  const a=atBike(),road=q.nearest(a).s,lie=mock(a,'car',1.1)
  window.lie=lie;window.startPoint=a
  const spot=q.recovery.find(bike,true)
  return [q.starts[i][0],!!a.deck,spot?+q.dist(spot,a).toFixed(1):null,road.e.id]
 },i)
 await key('r')
 const assessment=await p.evaluate(()=>{
  for(let k=0;k<500&&q.state.crashTimer;k++)q.step(1/120)
  const output=[!occupied(),q.state.crashTimer,!!bike.deck===!!startPoint.deck,Math.abs(bike.y-startPoint.y).toFixed(2)]
  q.keys.KeyW=true;run(.98);delete q.keys.KeyW;w.moving.delete(lie)
  return [...output,+bike.v.toFixed(2),q.state.crashTimer]
 })
 console.log(scene,...assessment)
 if(!assessment[0]||assessment[1]>0||!assessment[2]||assessment[4]<1||assessment[5]>0)fails.push(scene[0])
}
assert.deepEqual(fails,[])

await p.evaluate(()=>{
 window.originPoint=atBike()
 q.crash.throwRider('Wall impact',{x:0,z:0,hard:9})
 for(let i=0;i<240;i++)q.crash.step(1/120)
 window.plug=mock(originPoint,'car',205);delete plug.y
 for(let i=0;i<380&&q.G.downed;i++)q.crash.step(1/120)
 scoot.freeze=false
})
await ready()
assert(await p.evaluate(()=>!q.state.crashTimer&&!occupied()&&q.dist(bike,originPoint)>205))
await p.evaluate(()=>w.moving.delete(plug))
console.log('Recovery from fully blocked area passed')

console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
