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
await p.waitForFunction(()=>q.ctx.traffic?.wheels.length>0&&q.ctx.traffic.cars.length>15)
const start=await p.evaluate(()=>{
 scoot.freeze=true
 const {ctx,features}=scoot
 const sim=features.find(f=>f.name==='cars').traffic
 const riders=features.find(f=>f.name==='wheels').riders
 const horns=[]
 ctx.on('honk',c=>{if(c.takeoverStop-c.nose<25)horns.push([+sim.clock.toFixed(2),c.driver,c.long])})
 const step=dt=>{ctx.time+=dt; for(const f of features)f.step?.(dt,ctx)}
 const tick=(sec)=>{for(let i=0;i<Math.round(sec*30);i++)q.frame(1/30,step,true)}
 const options=q.nodes.filter(n=>n.main&&n.links.length>2&&q.dist(n,q.player)<150&&n.links.every(s=>!s.bridge&&!s.fw))
 function inbound(n,a){
  for(let i=Math.ceil(a.s+12);i<Math.min(a.head,a.s+65);i+=2){
   const k=i&(a.px.length-1)
   if(Math.hypot(a.px[k]-n.x,a.pz[k]-n.z)<10)return true
  }
  return false
 }
 const score=n=>sim.cars.filter(c=>inbound(n,c)).length+riders.all.filter(r=>r.on&&inbound(n,r)).length*2
 const site=options.sort((a,b)=>score(b)-score(a))[0]
 Object.assign(q.meet,site,{kind:0,name:site.links[0].n,brief:{name:'Takeover',action:'Block with 2 crew',time:2.2,reward:1100}})
 q.place({...site,yaw:q.player.yaw},false);q.resetActors()
 q.keys.KeyW=true; tick(.1);q.keys.KeyW=false
 window.test={site,step,tick,sim,riders,horns}
 return [site.i,site.links.map(s=>s.n),score(site),q.ctx.takeover?.node]
})
console.log('Start',start)
assert.equal(start[0],start[3])
const result=await p.evaluate(()=>{
 const {site,step,tick,sim,riders,horns}=test
 const cars=new Set(),bikes=new Set(),entered=new Set(),rolling=new Set()
 let wait=0,posts=0
 const name=c=>c.driver||c.w.kind
 for(let i=0;i<160;i++){
  tick(.1)
  if(!q.ctx.takeover)throw Error('Area closed at '+i/10+' '+JSON.stringify(q.state))
  wait=Math.max(wait,q.ctx.takeover.waiting)
  posts=Math.max(posts,q.squad.filter(a=>a.state==='Holding entrance').length)
  for(const c of sim.cars){
   if(c.takeoverStop-c.nose<6&&c.speed<.3)cars.add(c)
   if(q.dist(c,site)>45&&c.speed>4)rolling.add(c)
  }
  for(const r of riders.all)if(r.on&&r.takeoverStop-r.s<5&&r.v<.3)bikes.add(r)
  for(const c of [...cars,...bikes])if(q.dist(c,site)<11.79)entered.add(name(c))
 }
 test.held=[...cars,...bikes].map(a=>[a,a.s,a.id])
 return {cars:cars.size,bikes:bikes.size,horns,wait,posts,entered:[...entered],rolling:rolling.size,score:q.state.meetCount,
  stopped:[...cars].map(c=>[c.driver,Math.round(q.dist(site,c)),c.lamps&1]),err:scoot.error}
})
console.log('Hold',JSON.stringify(result))
await p.evaluate(()=>{
 const {site,held,tick}=test
 const lead=held.map(([c])=>c).filter(c=>c.driver).sort((a,b)=>q.dist(a,site)-q.dist(b,site))[0]
 if(!lead)return
 const yaw=Math.atan2(lead.x-site.x,site.z-lead.z)
 q.place({x:site.x,z:site.z,yaw},false)
 tick(.25)
})
await shot('trafficHold')
const release=await p.evaluate(()=>{
 const {site,tick,step,held,sim,riders}=test
 const road=site.links.find(s=>s.l>38)||site.links[0]
 const forward=road.a===site
 const lane=q.on(road,forward?36:road.l-36,1.6)
 q.place(lane,false);q.resetActors()
 tick(1.8)
 const closed=!!q.ctx.takeover
 for(let i=0;i<120*27;i++)step(1/120)
 return {closed,stillHeld:sim.cars.filter(c=>c.takeoverStop<Infinity).length,
 moved:held.filter(([c,s,id])=>c.id===id&&c.s>s+3).length,
 riders:riders.all.filter(r=>r.on&&r.takeoverStop<Infinity).length}
})
console.log('Cleared',release)
assert(result.stopped.every(c=>c[2]===1))
assert(result.cars>0&&result.wait>0&&result.rolling>0&&result.posts>0)
assert(result.horns.length>0&&result.horns.every(h=>h[1]!=='auto'))
assert(!result.entered.length&&!result.err)
assert(!release.closed&&!release.stillHeld&&!release.riders&&release.moved>0)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

