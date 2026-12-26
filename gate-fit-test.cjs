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
const report=await p.evaluate(()=>q.library.map(c=>{
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
 const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
 const gates=c.gates.map((g,n)=>{
  const point=k=>c.at(Math.max(0,Math.min(c.distance,g.d+k)))
  const delta=k=>Math.round(Math.abs(wrap(bearing(point(-k),g)-g.yaw))*180/Math.PI)
  const out=k=>Math.round(Math.abs(wrap(bearing(point(-k),point(k))-g.yaw))*180/Math.PI)
  return {n:n+1,d:Math.round(g.d),s:g.s.n,bonus:g.skill?.kind,a:delta(9),b:delta(16),short:out(5),mid:out(10),w:g.r,prev:Math.round(g.d-(c.gates[n-1]?.d||0))}
 })
 return {name:c.name,gates}
}))
require('fs').writeFileSync('fit.json',JSON.stringify(report))
for(const c of report){
 const odd=c.gates.filter(g=>g.a>18||g.short>14||g.mid>21||g.prev<13)
 console.log(c.name,c.gates.length,'bad',odd.length,JSON.stringify(odd.slice(0,4)))
}
const issues=await p.evaluate(()=>{
 const errors=[]
 for(const c of q.library){
  for(const [i,g] of c.gates.entries()){
   const x=Math.sin(g.yaw),z=-Math.cos(g.yaw)
   for(const [name,from,to,side,v,rise,win] of [
    ['correct',-.1,.1,0,14,0,true],['approach',-1,-.8,0,14,0,false],
    ['outside',-.1,.1,g.r+1.1,14,0,false],['reverse',.1,-.1,0,-5,0,false],
    ['flyover',-.1,.1,0,14,10,false],['stopped',0,0,0,0,0,false]]){
    const point=d=>({x:g.x+x*d-z*side,z:g.z+z*d+x*side,y:g.y+rise,yaw:g.yaw,v})
    const a=point(from),b=point(to),run=q.Trial.race(c,()=>'[]')
    run.index=i
    if(name==='outside'&&i===c.gates.length-1&&q.Trial.guidance(run,point(2)))errors.push([c.name,i,'missed finish'])
    if(q.Trial.checkGate(run,b,9,a.x,a.z,()=>g.y)!==win)errors.push([c.name,i,name])
   }
  }
 }
 return errors
})
console.log('Stripe failures',issues.length,issues.slice(0,4))
assert.deepEqual(issues,[])
for(const [id,number] of [[2,3],[2,7],[4,12],[9,4],[9,15],[10,5],[11,3],[12,7]]){
 if(await p.evaluate(()=>q.tt?.course.id)!==id){
  await key('t');if(id>=9)await p.click('[data-group="2"]');await p.click('#trialList button[data-course="'+id+'"]')
  await click('rideHere');await ready()
 }
 await p.evaluate(n=>{
  const t=q.tt,g=t.course.gates[n-1]
  t.count=8;t.index=n-1
  q.place(t.course.at(g.d-(n===3?7.5:n===12?11.5:10)))
 },number)
 await ready()
 await p.evaluate(()=>{scoot.freeze=true;q.tt.count=.001;for(let i=0;i<31;i++)q.frame(1/30,()=>{},true)})
 await shot('gate-'+id+'-'+number)
 assert(await p.evaluate(()=>{
  const obj=q.ctx.scene.getObjectByName('Active trial gate'),g=q.tt.course.gates[q.tt.index]
  const feet=[-1,1].map((s,i)=>{
   const post=obj.children[i*2],x=g.x+s*g.r*Math.cos(g.yaw),z=g.z+s*g.r*Math.sin(g.yaw)
   const base=obj.position.y+post.position.y-post.scale.y/2
   return Math.abs(base+.09-q.paintHeight({x,z,deck:g.deck}))<.015
  })
  const view=obj.position.clone();view.y+=1.5;view.project(q.ctx.camera)
  return Math.abs(view.x)<.85&&Math.abs(view.y)<.85&&Math.abs(view.z)<1&&obj.visible&&Math.abs(obj.rotation.y+g.yaw)<.001&&feet.every(Boolean)&&
    (g.s.r>=3||g.r<=g.s.r+.02)&&document.querySelector('#countdown').hidden
 }))
 await p.evaluate(()=>scoot.freeze=false)
}
assert(report.every(c=>c.gates.every(g=>g.a<27&&g.short<=18&&g.prev>=13)))
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
