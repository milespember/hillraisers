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
const hills=await p.evaluate(()=>q.library.filter(c=>c.hill).map(c=>({
 id:c.id,name:c.name,km:c.distance/1000,turns:c.turns.length,corners:c.gates.filter(g=>g.skill?.corner).length,
 low:Math.round(Math.min(...c.profile)),high:Math.round(Math.max(...c.profile)),gold:c.gold,
 legal:c.legs.every(l=>l.s.main&&!l.s.closed&&!l.s.e.tunnel&&l.s.e.cls!=='pedestrian'&&(!l.s.flow||l.sign===1))
})))
console.table(hills)
assert.equal(hills.length,4)
const issues=[]
for(const h of hills){
 await key('t');await p.click('[data-group="2"]');await p.click('[data-course="'+h.id+'"]')
 await p.waitForFunction(()=>!q.atlas.moving)
 await shot('hill'+h.id)
 await click('rideHere');await ready()
 const result=await p.evaluate(()=>{
  const c=q.tt.course
  return [c.id,q.state.mode,q.dist(c.start,q.player),c.gates.length]
 })
 console.log('start',h.name,result)
 assert(result[0]===h.id&&result[1]==='ride'&&result[2]<18)
 const clusters=await p.evaluate(()=>{
  const c=q.tt.course,out=[]
  // Keep whole bends in one loaded chunk, including the gate approaches.
  for(let d=0;d<c.distance;d+=174)out.push([d,Math.min(d+174,c.distance)])
  return out
 })
 let sampled=0,total=0
 for(const [lo,hi] of clusters){
  await p.evaluate(([lo,hi])=>{
   const t=q.tt,c=t.course
   t.count=90;t.index=c.gates.findIndex(g=>g.d>=(lo+hi)*.5)
   q.place(c.at((lo+hi)*.5))
  },[lo,hi])
  await ready()
  const pass=await p.evaluate(([lo,hi])=>{
   const c=q.tt.course,w=q.ctx.world,old=w.moving,issues=[]
   w.moving=new Set()
   const hit=(a,r=.4)=>w.collide(a.x,a.z,r,a.y).hit?.kind
   let n=0,gates=0
   try{
    for(let d=lo;d<hi;d+=2){
     const a=c.at(d)
     if(!w.settled(a.x,a.z,2,false))issues.push([d,'missing'])
     else if(hit(a,.5))issues.push([d,a.s.n,'center',hit(a,.5)])
     n++
    }
    for(const [i,g] of c.gates.entries()){
     if(g.d<=lo||g.d>hi)continue
     gates++
     const s=g.skill,side=s?.side||0
     const point=along=>({x:g.x+Math.sin(g.yaw)*along+Math.cos(g.yaw)*side,z:g.z-Math.cos(g.yaw)*along+Math.sin(g.yaw)*side,y:q.paintHeight(g),yaw:g.yaw,v:26})
     const a=point(-.25),b=point(.25),t=q.Trial.race(c,()=>'[]')
     t.index=i
     if(!q.Trial.checkGate(t,b,20,a.x,a.z,q.paintHeight)||s?.kind==='line'&&!t.hits)issues.push([i,'stripe'])
     if(s?.kind!=='line')continue
     for(const k of [-10,-7,-4,-2,0,2,5,7])for(const r of [-s.width,0,s.width]){
      const p=c.at(g.d+k,side+r)
      if(hit(p))issues.push([i,Math.round(g.d),g.s.n,'line',side,k,r,hit(p)])
     }
    }
   }finally{w.moving=old}
   return {n,gates,issues}
  },[lo,hi])
  total+=pass.gates;sampled+=pass.n
  issues.push(...pass.issues.map(a=>[h.name,...a]))
  if(pass.issues.length)console.log('inspect',h.id,lo,JSON.stringify(pass.issues.slice(0,5)))
 }
 console.log(h.name,sampled,'center samples',total,'gate crossings')
 assert.equal(total,result[3])
}
require('fs').writeFileSync('hills.json',JSON.stringify(issues))
console.log('issues',issues.length, 'errors',errors,'external',external)
assert(hills.every(c=>c.legal&&c.turns>=6&&c.corners>=1&&c.high-c.low>65&&c.gold>0))
assert.equal(issues.length+errors.length+external.size,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
