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
await ready();await click('startGame');await key('Escape');
// Exercise live controls on every bend. Stop random traffic so repeated
// runs test the road, the bike and static obstructions on the same line.
// Presidio Run also covers Lincoln Boulevard below both Parkway spans.
for(const id of [4,9,10,11,12]){
 await key('t');await p.click('[data-group="'+(id===4?0:2)+'"]');await p.click('[data-course="'+id+'"]')
 await click('rideHere');await ready()
 await p.evaluate(()=>{
  scoot.freeze=true
  const t=q.tt,c=t.course,k=q.keys,p=q.player,w=q.ctx.world
  t.count=.001;window.prevMoving=w.moving;w.moving=new Set()
  let prev=0,last=0,still=0,brake=[],high=0,n=0
  const {sin,cos,atan2,sqrt,max,min,abs,hypot}=Math
  const at=d=>c.at(min(c.distance,max(0,d)))
  const angle=(x,z)=>atan2(x,-z)
  const wrap=a=>atan2(sin(a),cos(a))
  // Estimate bend speed from curvature, then allow distance to brake.
  const speed=Array.from({length:Math.ceil(c.distance)+1},(_,d)=>{
   const a=at(d-6),b=at(d),e=at(d+6)
   const angleDiff=abs(wrap(angle(e.x-b.x,e.z-b.z)-angle(b.x-a.x,b.z-a.z)))
   return min(25,max(4.7,sqrt(5.5*6/max(.03,angleDiff))))
  })
  for(let i=speed.length-2;i>=0;i--)speed[i]=min(speed[i],sqrt(speed[i+1]**2+7.3))
  for(let i=1;i<speed.length;i++)speed[i]=min(speed[i],sqrt(speed[i-1]**2+6.5))
  window.test=()=>{
   const start=prev
   w.update(p.x,p.z)
   for(let j=0;j<1000&&q.state.mode==='ride';j++){
    let d=prev,err=Infinity
    for(const l of c.legs){
     if(l.d>prev+25||l.d+l.s.l<prev-18)continue
     const dx=p.x-l.a.x,dz=p.z-l.a.z,u=max(0,min(l.s.l,(dx*l.s.dx+dz*l.s.dz)*l.sign))
     const e=hypot(dx-u*l.s.dx*l.sign,dz-u*l.s.dz*l.sign)
     if(e<err){d=l.d+u;err=e}
    }
    high=max(high,err)
    if(abs(prev-d)<.025)still++;else still=0
    prev=d
    if(d>=start+75||w.settled(p.x,p.z,28,false)===false)return {d}
    let g=c.gates[t.index]
    if(still>80||err>7||q.state.crashTimer||d>g.d+6||q.state.elapsed>500)return {done:1,crash:q.state.crashTimer,still,err,d,gate:t.index,gd:g.d,street:g.s.n,v:p.v,elapsed:q.state.elapsed,hits:t.hits,high,brake}
    // Aim through the next corner at 30 Hz using only W/A/S/D.
    const target=speed[min(speed.length-1,Math.round(d+2))]
    const l=max(3.4,p.v*.52)
    const a=at(d+l),b=at(d+l*1.55)
    const aim=angle(a.x-p.x,a.z-p.z)
    const ahead=angle(b.x-p.x,b.z-p.z)
    const delta=wrap(aim+.46*wrap(ahead-aim)-(p.yaw+p.slip-1.9*p.lean/max(8,p.v)))
    k.KeyD=delta>.016;k.KeyA=delta<-.016;k.KeyW=p.v<target;k.KeyS=p.v>target+.6
    const hint=q.Trial.guidance(t,p)
    if(hint?.brake&&d-last>40){last=d;brake.push([Math.round(d),Math.round(hint.d)])}
    if(n++%12===0)q.frame(1/30,()=>{},true)
    else for(let i=0;i<4&&q.state.mode==='ride';i++)q.step(1/120)
   }
   return {done:1,mode:q.state.mode,prev,high,raw:q.state.elapsed,hits:t.hits,gates:t.index,net:q.state.elapsed-t.saved,brake}
  }
 })
 for(let i=0;i<135;i++){
  const r=await p.evaluate(()=>test())
  if(r.done||i===134){
   console.log('run',id,JSON.stringify(r));await shot('run'+id)
   assert.equal(r.mode,'results','Did not finish course '+id)
   assert.equal(r.gates,await p.evaluate(()=>q.tt.course.gates.length))
   break
  }
  await p.waitForTimeout(66)
 }
 await p.evaluate(()=>{q.ctx.world.moving=prevMoving;scoot.freeze=false})
 await click('finishHome')
}
assert.deepEqual(errors,[]);assert.deepEqual([...external],[])
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
