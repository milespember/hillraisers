const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require('fs');
const dir=process.env.SHOTS;if(dir)fs.mkdirSync(dir,{recursive:true});
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
try{
const p=await browser.newPage({viewport:{width:1088,height:640}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:55000})
await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'?q=high#inspect');await ready();await p.click('#startGame');await p.keyboard.press('Escape');await p.keyboard.press('w');await p.waitForTimeout(400);await p.keyboard.press('Enter');await ready()
await p.waitForFunction(()=>q.state.mode==='ride')
await p.evaluate(()=>{
 const N=scoot.features.find(f=>f.name==='freeway').net, cars=scoot.features.find(f=>f.name==='cars').fleet
 window.pos=(id,s)=>{
 const t=N.tracks[id],u=s/t.step,k=Math.floor(u),j=(t.start+k)*4,f=u-k
 const [x,y,z]=[0,1,2].map(a=>N.p[j+a]+f*(N.p[j+a+4]-N.p[j+a]))
 return {x,y,z,yaw:Math.atan2(N.p[j+4]-N.p[j],N.p[j+2]-N.p[j+6])}
 }
 window.track=(id,c,s)=>{window.subject={id,c,s};scoot.freeze=false;const r=pos(id,s-60);q.place(r);q.G.collisionTime=999;return [N.rank[c],N.tracks[id].len,scoot.ctx.hour]}
 window.snap=async(d,frame)=>{
  scoot.freeze=true
  const {id,c,s}=subject,ctx=scoot.ctx,t=N.tracks[id],a=s+frame*t.v/12
  ctx.time=ctx.u.time.value=(a-N.at[c]+t.len)%t.len/t.v
  const m=pos(id,a),b=pos(id,a-d),cam=ctx.camera
  cam.position.set(b.x,b.y+1.6,b.z);cam.lookAt(m.x,m.y+1,m.z);cam.updateMatrixWorld()

  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))

  const car=cars.bodies[N.kind[c]]
  const coverage=[]
  for(let i=0;i<4;i++){
   const g=car.sets[i]
   for(let j=0;j<g.n*16;j+=16){
    if(Math.hypot(g.data[j]+cars.o.x-m.x,g.data[j+1]-m.y,g.data[j+2]+cars.o.z-m.z)<.1)coverage.push([i,g.data[j+3]])
   }
  }
  return [coverage,scoot.error]
 }
})
// Fixed afternoon traffic on the high preset. These three real drivers
// used to be 3–16% opaque at all distances, including within ten metres.
let bad=0
for(const [name,id,c,s] of [['gold',188,5147,4000],['bay',155,4082,5730],['lick',214,7732,1650]]){
 console.log(name,await p.evaluate(([i,c,s])=>track(i,c,s),[id,c,s]));await ready()
 for(const [i,d] of [10,12,16,19,20,21,23,36,68,74,78,82,100,180,212,230,280,340].entries()){
  const [levels,err]=await p.evaluate(([d,i])=>snap(d,i),[d,i])
  const coverage=levels.reduce((a,b)=>a+Math.abs(b[1]),0)
  if(levels.length!==1||coverage!==1||err){
   bad++
   console.log(name,i,d,levels,err)
  }
  if(dir&&[0,1,2,4,7].includes(i))await p.screenshot({path:dir+'/'+name+i+'.jpg',quality:90})
 }
}
// Hover across the same detail threshold in both directions. Each body
// must stay opaque and parked cars sharing a lot must switch independently.
const street=await p.evaluate(()=>{
 const fleet=scoot.features.find(f=>f.name==='cars').fleet
 const travel=new Float32Array(8),cam=scoot.ctx.camera,body=fleet.bodies[0]
 function sample(distance,axle){
  fleet.begin(cam)
  const z=cam.position.z-distance*fleet.far[1]*fleet.scale*body.big
  fleet.add(0,cam.position.x,cam.position.y,z,[0,0,0,1],0,0,0,0,0,1,true,0,travel,axle)
  return body.sets.flatMap((s,i)=>s.n?[[i,s.data[3]]]:[])
 }
 return [sample(.97,0),sample(1.01,0),sample(.99,0),sample(.99,4),sample(.89,0)]
})
assert.deepEqual(street,[[[1,1]],[[2,1]],[[2,1]],[[1,1]],[[1,1]]])
console.log('failures',bad,'errors',errors);assert.equal(bad,0);assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
