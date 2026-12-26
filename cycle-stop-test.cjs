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
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.waitForFunction(()=>q.ctx.traffic?.wheels.length>=3)
const stopped=await p.evaluate(()=>{
 scoot.freeze=true
 const {ctx,features}=scoot
 const sim=features.find(f=>f.name==='wheels').riders
 // Isolate the bicycle planner on real city lanes. Use an empty, green-light
 // approach to ensure the crew boundary itself is what made the rider stop.
 const results=[]
 sim.a.cars=sim.a.trams=sim.a.folk=()=>[]
 sim.a.light=()=>2
 sim.a.me.on=false
 ctx.crewTraffic=[]
 for(const r of sim.all){
  if(!r.on||r.dead||r.end||r.head-r.s<31)continue
  const k=Math.floor(r.s+28)&127
  const area={x:r.px[k],z:r.pz[k],radius:11.79,y:r.w.y,node:-1}
  if(q.dist(r,area)<25||!sim.a.has(area.x,area.z))continue
  ctx.takeover=area
  let min=Infinity
  for(let j=0;j<120*19;j++){
   if(j%8===0)sim.think(r,8/120)
   sim.ride(r,1/120)
   min=Math.min(min,q.dist(area,r.w))
  }
  const entry={kind:r.w.kind,min,wait:r.foot&&r.on&&r.v===0,s:r.s}
  ctx.takeover=undefined
  for(let j=0;j<120*4;j++){
   if(j%8===0)sim.think(r,8/120)
   sim.ride(r,1/120)
  }
  entry.moved=r.s-entry.s
  results.push(entry)
 }
 return results
})
console.log('Riders after nineteen seconds',stopped)
assert(stopped.length>0&&stopped.every(r=>r.wait&&r.min>11.79&&r.moved>1))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

