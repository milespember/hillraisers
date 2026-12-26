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
await ready();await click('startGame');await key('Escape');await ready()
const courses=await p.evaluate(()=>q.library.map(c=>({
 group:c.group,name:c.name,skills:c.skills,turns:c.turns.length,jumps:c.jumps.length,gates:c.gates.length,
 legal:c.legs.every(l=>c.dunes?l.s.sand:l.s.main&&!l.s.closed&&(!l.s.flow||l.sign===1)),
 clear:c.gates.every(g=>c.jumps.every(j=>Math.abs(g.d-j.d)>=35)),
 length:Math.round(c.distance)
})))
console.table(courses)
assert.deepEqual(courses.map(c=>c.jumps),[2,0,0,1,0,1,1,2,2,0,1,0,0,5])
assert(courses.every(c=>c.legal&&c.clear&&(c.turns>=6||c.name==="Golden Gate Rush"&&c.skills>=18)))
const dune=courses.find(c=>c.name==='Dune Hopper')
assert(dune.turns>=14&&dune.skills===9&&dune.gates===26)
assert(await p.evaluate(()=>{
 const {turns}=q.library.find(c=>c.dunes)
 const hooks=turns.filter(t=>Math.abs(t.angle)>3)
 return hooks.length===2&&hooks[0].angle*hooks[1].angle<0&&turns[0].d<50
}))
let launches=0
for(let i=0;i<courses.length;i++){
 await key('t')
 await p.click('[data-group="'+(courses[i].group)+'"]')
 await p.click('#trialList button[data-course="'+i+'"]')
 await shot('trial'+i)
 await click('rideHere');await ready()
 assert.equal(await p.evaluate(()=>q.tt.course.id),i)
 for(let j=0;j<courses[i].jumps;j++){
  await p.evaluate(j=>{
   const t=q.tt,c=t.course,d=c.jumps[j].d
   q.place(c.at(d-56))
   t.index=c.gates.findIndex(g=>g.d>d-56)
   t.count=3
  },j)
  await ready()
  const result=await p.evaluate(j=>{
   scoot.freeze=true
   const t=q.tt,c=t.course,d=c.jumps[j].d
   t.count=0
   q.place(c.at(d-56),false)
   q.player.v=18;q.keys.KeyW=true
   // Isolate the physical ramp and stationary scenery. Traffic would
   // otherwise be frozen across a random approach for all 660 steps.
   const world=q.ctx.world,moving=world.moving
   world.moving=new Set()
   const priorHits=t.hits
   let air=0
   for(let step=0;step<940;step++){
    q.step(1/120)
    if(q.player.air)air++
    if(t.hits>priorHits||q.state.crashTimer)break
   }
   world.moving=moving
   q.keys.KeyW=false
   const landing=q.player.touch
   scoot.freeze=false
   return [c.name,j,air,landing?.distance,q.state.crashTimer,t.hits-priorHits,t.reward,t.index]
  },j)
  console.log('ramp',result)
  if(result[2]>12&&result[3]>3&&!result[4]&&result[5])launches++
 }
}
assert.equal(launches,courses.reduce((n,c)=>n+c.jumps,0))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

