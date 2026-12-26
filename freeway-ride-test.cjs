const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require('fs');
const dir=process.env.SHOTS;if(dir)fs.mkdirSync(dir,{recursive:true});
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
try{
const p=await browser.newPage({viewport:{width:1088,height:640}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:55000})
await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'?q=high&traffic=0#inspect');await ready();await p.click('#startGame');await p.keyboard.press('Escape');await p.keyboard.press('w');await p.waitForTimeout(400);await p.keyboard.press('Enter');await ready()
await p.waitForFunction(()=>q.state.mode==='ride')
// Follow the surveyed line at boost speed to exercise the actual suspension
// at the same stations each run. Steering and traffic are outside this test.
for(const [id,start,end,side] of [[6199,220,385,-4.8],[19258,275,462,4.8],[6069,40,94,3.6],[8153,300,365,5.8],[18312,420,461,4.8],[10338,3,153,0],[12383,100,194,0],[5699,10,160,0],[19260,105,146,-4.8],[8145,275,329,0],[7043,35,145,-1.4]]){
 const location=await p.evaluate(([id,start,side])=>{
  const {G,ctx}=q,e=ctx.graph.edges[id]
  window.point=s=>{
   const {x,z,dx,dz}=ctx.graph.along(e,s)
   const deck=e.bridge?q.roads.find(r=>r.e===e&&r.start<=s&&r.start+r.l+.01>=s):null
   return {x:x-dz*side,z:z+dx*side,yaw:Math.atan2(dx,-dz),deck}
  }
  scoot.freeze=false;G.started=false;G.collisionTime=999
  q.place(point(start))
  return [e.name,e.len]
 },[id,start,side])
 await ready()
 await p.waitForTimeout(230)
 const result=await p.evaluate(([start,end])=>{
  scoot.freeze=true
  const {G,player:r}=q
  q.place(point(start),false)
  const world=q.ctx.world,collide=world.collide
  world.collide=(x,z)=>({x,z,hit:null})
  G.started=true
  let peakAt=0,air=0,jump=0,pitch=0,delta=0,count=0,off=0
  for(let s=start;s<end-.4;s+=.33){
   const {x,z,yaw}=point(s)
   Object.assign(r,{x,z,yaw,slip:0,v:39.6})
   const y=r.y
   q.step(1/120)
   if(G.crashTimer>0)throw Error('crash at '+s)
   const span=G.currentQ?.s?.e?.id
   if(((span===19258&&s>306&&s<423)||(span===6199&&s>246&&s<344))&&!r.deck)throw Error('Missing deck at '+s)
   if(!G.currentQ?.s?.fw)off++
   count++
   if(r.air)air++
   jump=Math.max(jump,r.lift)
   pitch=Math.max(pitch,Math.abs(r.pitch))
   if(Math.abs(r.y-y)>delta)peakAt=s
   delta=Math.max(delta,Math.abs(r.y-y))
  }
  world.collide=collide
  G.started=false
  return {count,off,air,jump,pitch,delta,peakAt}
 },[start,Math.min(end,location[1])])
 console.log(id,location[0],JSON.stringify(result))
 if(dir)await p.screenshot({path:dir+'/'+id+'.jpg'})
 assert.ok(result.count>50)
 if(result.air||result.off||result.delta>.12||result.pitch>.22)process.exitCode=1
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
