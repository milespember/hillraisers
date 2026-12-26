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
const riding=()=>p.evaluate(()=>document.body.classList.contains('riding'))
const initial=await riding()
if(!initial)await key('c')
await shot('helmet')
const data=await p.evaluate(()=>{
 scoot.freeze=true
 const c=q.library.find(c=>c.span),p=q.player,k=q.keys,dt=1/120,world=q.ctx.world
 const moving=world.moving;world.moving=new Set()
 // Traverse the same deck in free roam at fixed speeds. Leave steering,
 // heading, tyre loads and suspension to the game. No race ramps or cars.
 function pass(d,speed,steer=false){
  const a=c.at(d)
  q.place(a,false);k.KeyW=true
  let peak=0,roll=0,slip=0,work=0,load=0,end=0,shake=0
  for(let i=0;i<480;i++){
   p.v=speed/2.23694
   if(i%12===0){
    const heading=p.yaw+p.slip-a.yaw
    const correction=end+p.v*.94*heading-1.72*p.lean
    k.KeyA=steer&&correction>.46
    k.KeyD=steer&&correction<-.46
    if(k.KeyA||k.KeyD)work++
   }
   q.step(dt)
   if(p.air||q.state.crashTimer||!p.deck||!Number.isFinite(p.v))throw Error('Lost control at '+[d,speed,i,end])
   end=(p.x-a.x)*Math.cos(a.yaw)+(p.z-a.z)*Math.sin(a.yaw)
   peak=Math.max(peak,Math.abs(end))
   slip=Math.max(slip,Math.abs(p.slip)*57.296)
   roll=Math.max(roll,Math.abs(p.lean)*57.296)
   load=Math.max(load,Math.abs(p.support-1))
   shake=Math.max(shake,Math.abs(p.surface.shake))
  }
  k.KeyA=k.KeyD=k.KeyW=false
  return {end,peak,roll,slip,work,load,shake}
 }
 const starts=[13,110,202,309,413,548,640,731,845,974,1076,1177,1276,1377]
 const tests=[]
 for(const speed of [30,40,50,60,70]){
  for(const steer of [false,true]){
   const runs=starts.map(d=>pass(d,speed,steer)),mean=k=>runs.reduce((a,r)=>a+r[k],0)/runs.length
   tests.push({speed,steer,mean:mean('peak'),worst:Math.max(...runs.map(r=>r.peak)),roll:mean('roll'),slip:mean('slip'),work:mean('work'),load:mean('load'),shake:mean('shake')})
  }
 }
 const repeat=JSON.stringify(pass(13,70))===JSON.stringify(pass(13,70))
 // Compare feeding the throttle with rolling off on the same bend.
 // Let the box settle in fifth before the turn. After the apex, release
 // steering and the throttle to measure grip recovery.
 function bend(d,sign,gas){
  const a=c.at(d)
  q.place(a,false)
  k.KeyW=true
  for(let j=0;j<100;j++){p.v=26;q.step(dt)}
  let peak=0
  k.KeyW=gas;k.KeyA=sign<0;k.KeyD=sign>0
  for(let j=0;j<102;j++){
   q.step(dt)
   peak=Math.max(peak,Math.abs(p.slip))
   if(q.state.crashTimer)throw Error('Unexpected fall in bend')
  }
  const exit=p.v
  k.KeyA=k.KeyD=k.KeyW=false
  // Hold the patch for recovery to remove the outside rail from the test.
  for(let j=0;j<98;j++){
   p.x=a.x;p.z=a.z;p.yaw=a.yaw-p.slip
   q.step(dt)
  }
  return {peak:peak*57.296,exit,residual:Math.abs(p.slip)*57.296}
 }
 const bends=[90,490,920].flatMap(d=>[-1,1].map(sign=>[bend(d,sign,true),bend(d,sign,false)]))
 world.moving=moving
 return {tests,repeat,bends}
})
console.table(JSON.parse(JSON.stringify(data.tests,(k,v)=>typeof v==='number'?+v.toFixed(4):v)))
console.log('helmet default',initial,'repeatable',data.repeat,errors)
console.log('Corner pairs (power, coasting)',JSON.stringify(data.bends,(k,v)=>typeof v==='number'?+v.toFixed(2):v))
for(const [power,coast] of data.bends){
 assert(power.exit>coast.exit)
 assert(power.peak>coast.peak+1.5)
 assert(power.residual<power.peak*.75)
}
assert(initial)
assert(data.repeat)
const [slow,,city,,open,,fast,,top,corrected]=data.tests
assert(slow.worst<.01&&city.worst<.28)
assert(open.mean>.25&&fast.mean>open.mean&&top.mean>fast.mean)
assert(top.mean>1.25&&top.worst<5.3&&top.load>.1&&top.shake>.01)
assert(corrected.worst<.65&&corrected.work>1&&corrected.work<12)
assert(!errors.length)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
