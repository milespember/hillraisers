const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});
p.on('pageerror',e=>console.log(e.stack?.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))});
await p.goto('http://127.0.0.1:8642/#inspect');
await p.locator('#start:enabled').waitFor({timeout:60000});await p.click('#startGame');await p.click('#skipFilm');await p.click('#hooligan');await p.click('#crewHere');
await p.waitForFunction(()=>scoot.ready&&!q.pending&&scoot.ctx.traffic.cars.length>0,null,{timeout:30000});
await p.evaluate(()=>{
 const cars=scoot.features.find(f=>f.name==='cars');
 window.sim=cars.traffic;
 window.horns=[];q.ctx.on('honk',c=>horns.push([c.driver,c.kind,c.long]));
 window.report=()=>{let a=sim.cars,r=q.ctx.ride,keys=k=>a.reduce((o,c)=>{o[c[k]]=(o[c[k]]||0)+1;return o},{});return [scoot.ready,scoot.error,sim.clock.toFixed(2),q.state.elapsed,a.length,keys('driver'),keys('kind'),keys('service'),a.filter(c=>c.flex).length,a.filter(c=>c.speed>1).length,a.filter(c=>Math.hypot(c.x-r.x,c.z-r.z)<100).length,q.ctx.crowd.people.length,sim.wheels.length,sim.stats,sim.activity,sim.delays.size, horns.slice(-4)]};
 window.fast=(sec)=>{const {ctx,features}=scoot;for(let i=0;i<sec*120;i++){ctx.time+=1/120;for(let f of features)if(f.step)f.step(1/120,ctx)}ctx.u.time.value=ctx.time};
});

const assert=require('node:assert/strict');
await p.waitForTimeout(1800);
const result=await p.evaluate(()=>{
  scoot.freeze=true;
  const {ctx}=scoot, traffic=sim, r=ctx.ride, crew=ctx.crewTraffic;
  const before=traffic.cars.map(c=>[c,c.id,c.x,c.z]);
  const walkers=ctx.crowd.people.map(c=>[c,c.x,c.z]);
  fast(2);
  const moving=before.filter(([c,id,x,z])=>c.id===id && Math.hypot(x-c.x,z-c.z)>1).length;
  const walking=walkers.filter(([c,x,z])=>Math.hypot(x-c.x,z-c.z)>.3).length;
  const lights=new Set();
  for(const c of traffic.cars)for(let j=0;j<c.ng;j++){
    const g=c.gates[j];
    if(ctx.graph.ctl[g.node]===2)for(let t=0;t<120;t++)lights.add(traffic.w.light(g.node,g.edge,t));
  }
  // Put the crew across the paths of existing traffic, then clear the lane.
  const options=traffic.cars.filter(c=>!c.role&&!c.service&&c.gap>13&&c.speed>2&&Math.hypot(c.x-r.x,c.z-r.z)<200 &&
    (!c.ng||c.gates[0].i0-c.nose>17)).sort((a,b)=>a.patience-b.patience);
  const selected=[];
  for(const c of options){
    if(selected.length===4)break;
    if(selected.some(a=>Math.hypot(a.x-c.x,a.z-c.z)<30))continue;
    selected.push(c);
  }
  const lead=selected[0];
  if(lead){
    const i=Math.floor(lead.nose+12)&255;
    crew.forEach((w,k)=>{
      const lateral=k*1.85;
      Object.assign(w,{x:lead.px[i]+lateral*lead.lx[i],z:lead.pz[i]+lateral*lead.lz[i],
        y:lead.py[i],yaw:lead.yaw+Math.PI/2,speed:0});
    });
  }
  fast(10);
  const held=traffic.cars.filter(c=>c.blockedByCrew).map(c=>[c,c.id,c.s]);
  ctx.crewTraffic=[];
  fast(8);
  const recovered=held.filter(([c,id,s])=>c.id===id&&!c.blockedByCrew&&c.s>s+.5).length;
  // Apply a temporary delay to upcoming exits to exercise alternate legal turns.
  const candidates=traffic.cars.filter(c=>c.ng&&!c.role&&!c.service&&c.gates[0].i0-c.nose>21);
  for(const c of candidates)traffic.delays.set(c.gates[0].outgoing,traffic.clock+6);
  fast(10);
  const legal=traffic.cars.every(c=>Number.isFinite(c.x+c.y+c.z+c.speed)&&c.speed>=0);
  return {elapsed:q.state.elapsed,moving,walking,lights:[...lights],held:held.length,recovered,
    activity:traffic.activity,stats:traffic.stats,horns,legal,errs:scoot.error};
});
console.log(result);
assert(result.legal && result.errs===0 && result.elapsed===0);
assert(result.moving>0 && result.walking>0);
assert.equal(result.lights.length,3);
assert(result.activity.articulated>0);
assert(result.activity.pickups+result.activity.deliveries>0);
assert(result.activity.departures>0);
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
