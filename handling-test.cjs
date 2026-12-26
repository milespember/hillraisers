const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto('http://127.0.0.1:8642/#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await key('w');await key('Enter');await ready();
const benchmark=()=>p.evaluate(()=>{
 scoot.freeze=true
 const a=q.player, start=q.starts[6][1], dt=1/120
 // Repeat on a single street patch so traffic, hills and curbs don't affect comparisons.
 const reset=()=>{q.place(start,false);q.keys.KeyW=true;q.keys.KeyD=q.keys.KeyX=q.keys.KeyS=false}
 const step=()=>{
  a.x=start.x;a.z=start.z;a.yaw=start.yaw-a.slip
  q.step(dt)
  if(q.state.crashTimer||a.air||!Number.isFinite(a.v))throw Error('Invalid patch')
  return a.yaw+a.slip-start.yaw
 }
 reset()
 const times=[],shifts=[]
 let gear=1
 for(let i=1;i<=1200;i++){
  step()
  if(q.state.gearNo!==gear){gear=q.state.gearNo;shifts.push([gear,i*dt,a.v])}
  if(a.v*2.237>10*(times.length+1))times.push(i*dt)
 }
 const top=a.v*2.237
 const launch=v=>{reset();for(let i=0;i<1300&&a.v<v;i++)step()}
 launch(20)
 q.keys.KeyW=false;q.keys.KeyS=true
 const begin=a.trip
 for(let i=0;i<600&&a.v>.01;i++)step()
 const stop=a.trip-begin
 // Hold both controls to stay stopped, then back up and pull away.
 q.keys.KeyW=true
 for(let i=0;i<100;i++)step()
 const held=a.v
 q.keys.KeyW=false
 for(let i=0;i<110;i++)step()
 const reverse=a.v
 q.keys.KeyS=false;q.keys.KeyW=true
 for(let i=0;i<150;i++)step()
 const restart=a.v
 const turn=(v,skid,tap=false)=>{
  launch(v)
  let angle=0,peak=0,g=0,lock=0
  for(let i=0;i<220;i++){
   q.keys.KeyD=i<(tap?12:108);q.keys.KeyX=skid&&i>=26&&i<83
   q.keys.KeyW=!q.keys.KeyX
   const d=step()
   angle+=d
   g=Math.max(g,Math.abs(d)*a.v/dt/9.81)
   peak=Math.max(peak,Math.abs(a.slip));lock=Math.max(lock,a.lock)
  }
  return {angle:angle*57.296,peak:peak*57.296,g,lock,end:a.slip,stunt:q.state.stunt}
 }
 return {held,reverse,restart,times,shifts,top,stop,slow:turn(10,false),fast:turn(26,false),tap:turn(26,false,true),slide:turn(16,true)}
})
const dry=await benchmark()
await key('Escape');await click('rideSettings');await p.click('#fogMode [data-index="3"]')
await click('done');await click('resume')
const wet=await benchmark()
for(const data of [dry,wet]){
 console.log(JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(3):v))

 assert(data.held===0&&data.reverse< -1&&data.restart>3)
 assert.deepEqual(data.shifts.map(s=>s[0]),[2,3,4,5])
 assert(data.top>66&&data.top<76)
 assert(data.fast.g<1.45&&data.fast.g>.85)
 assert(data.tap.angle>0&&data.tap.angle<1.5)
 assert(data.slide.peak>12&&data.slide.peak<29&&Math.abs(data.slide.end)<.02)
 assert(data.slide.stunt==='Clean slide')
}
assert(dry.times[5]<5.85&&wet.stop>dry.stop+1&&wet.fast.g<dry.fast.g*.88)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

