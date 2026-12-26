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
await ready();await click('startGame');await key('Escape');await click('hooligan');await key('Enter');await ready()
await p.keyboard.down('w')
await p.waitForFunction(()=>q.state.elapsed>1.6);await p.keyboard.up('w')
const hits=await p.evaluate(()=>{
 const w=q.ctx.world,player=q.player
 const step=()=>{q.ctx.time+=1/120;q.frame(1/120,dt=>{for(const f of scoot.features)f.step?.(dt,q.ctx)},true)}
 function overlaps(x,z,y,yaw){
  return [-.75,-.25,.25,.75].some(d=>w.collide(x+Math.sin(yaw)*d,z-Math.cos(yaw)*d,.345,y).hit)
 }
 scoot.freeze=true
 const results=[],tested=new Set()
 const pool=[...q.ctx.traffic.cars]
 console.log('traffic',pool.length,pool.filter(a=>a.circles?.length&&a.solid).map(a=>a.kind).slice(0,24))
 for(let attempt=0;attempt<7;attempt++){
  const cars=q.ctx.traffic.cars.filter(a=>a.circles?.length&&a.solid&&!tested.has(a)&&a.speed<17&&q.dist(a,player)<70)
  const list=cars.sort((a,b)=>(a.kind==='streetcar')-(b.kind==='streetcar')||b.len-a.len)
  let hit=null
  for(const a of list){
   const yaw=Math.PI-a.yaw,back=a.circles[0],fx=Math.sin(yaw),fz=-Math.cos(yaw)
   const d=back.r+1.15,x=back.x-d*fx,z=back.z-d*fz
   if(w.surface(x,z)!==0||overlaps(x,z,a.y,yaw))continue
   hit={x,z,yaw,a};break
  }
  if(!hit)break
  tested.add(hit.a);q.place(hit,false);q.recovery.reset()
  player.v=19
  for(let i=0;i<30&&!q.state.crashTimer;i++)step()
  if(!q.state.crashTimer)continue
  const start={x:player.x,z:player.z}
  for(let i=0;i<450&&q.state.crashTimer;i++)step()
  const overlap=overlaps(player.x,player.z,player.y,player.yaw)
  const end={x:player.x,z:player.z}
  q.keys.KeyW=true
  for(let i=0;i<110;i++)step()
  delete q.keys.KeyW
  results.push([hit.a.kind,overlap,q.dist(start,end).toFixed(2),q.dist(player,end).toFixed(2),q.state.crashTimer])
  if(q.cops.length||q.state.crashTimer)break
 }
 return results
})
console.log('live collisions [vehicle, blocked, recovery distance, ride distance, crash timer]',hits)
assert(hits.length>=1&&hits.every(row=>!row[1]&&+row[3]>1&&row[4]===0))

console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
