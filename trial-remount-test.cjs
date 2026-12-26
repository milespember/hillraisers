// Run against a local production build with GAME_URL and CHROME_PATH.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.GAME_URL||'http://127.0.0.1:8671/'
;(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const page=await browser.newPage({viewport:{width:1280,height:760}}),errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,300))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
await page.goto(base+'#inspect',{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
const press=k=>page.keyboard.press(k)
await press('Enter');await page.waitForTimeout(600);await press('Escape');await page.waitForTimeout(450);await press('t')
await page.locator('#rideHere').click()
const ready=()=>page.waitForFunction(()=>q.tt&&!q.pending&&q.state.mode==='ride',null,{timeout:60000})
await ready()
// Sample every directed route, including roads used against their graph
// storage direction. Compare to the local course tangent, not a straight
// line to the gate which can point through buildings at a corner.
const {trialAnchor}=await import('./src/recovery.js')
const fixtures=await page.evaluate(()=>q.library.map(c=>{
 const legs=c.legs.map(({a,s,sign,d,yaw})=>({a:{x:a.x,z:a.z},s:{l:s.l,dx:s.dx,dz:s.dz,bridge:!!s.bridge},sign,d,yaw}))
 return {name:c.name,legs,gates:c.gates.map(g=>({d:g.d}))}
}))
let checks=0
for(const course of fixtures){
 course.at=d=>({...course.legs.findLast(l=>l.d<=d),d})
 for(const [index,g] of course.gates.entries()){
  const prev=course.gates[index-1]?.d||0
  if(g.d-prev<16)continue
  const d=(prev+g.d-12)/2,l=course.at(d),r=d-course.legs.findLast(x=>x.d<=d).d
  const p={x:l.a.x+r*l.s.dx*l.sign,z:l.a.z+r*l.s.dz*l.sign,deck:l.s.bridge,yaw:l.yaw+Math.PI}
  const a=trialAnchor({course,index},p)
  assert(Math.abs(a.d-d)<.01&&Math.cos(a.yaw-l.yaw)>.98,course.name+' gate '+index)
  checks++
 }
}
console.log('Signed legs',fixtures.length,checks)
assert(checks>100)
for(const scenario of ['bridge','reverse','miss']){
 await page.evaluate(scenario=>{
  const c=scenario==='bridge'?q.library.find(c=>c.span):q.library.find(c=>!c.span&&c.legs.some(l=>l.sign<0&&l.s.l>35))
  const leg=c.legs.find(l=>(scenario==='bridge'?l.s.bridge:l.sign<0&&!l.s.bridge)&&l.s.l>35&&c.gates.some(g=>g.d>l.d+30))
  const d=leg.d+leg.s.l*.4
  const i=c.gates.findIndex(g=>g.d>d+10)
  const point=c.at(scenario==='miss'?c.gates[i].d+3:d)
  window.testPoint={...point,yaw:point.yaw+Math.PI}
  q.G.tt=q.Trial.race(c,()=>null);q.tt.index=i
  q.place(testPoint);scoot.freeze=false
 },scenario)
 await ready()
 const result=await page.evaluate(()=>{
  scoot.freeze=true
  const {G,player:p,tt}=q,course=tt.course,i=tt.index
  q.place(testPoint,false);tt.count=0;G.started=true;G.view=0;G.keys={}
  q.ctx.world.moving.clear();q.ctx.traffic.cars.splice(0)
  q.draw(0);q.crash.throwRider('Wipeout',{x:0,z:0,hard:6})
  const t=G.elapsed
  for(let n=0;n<660&&G.downed;n++)q.step(1/120)
  q.draw(.03);q.hud()
  const fix=q.recovery.find(p,true,false,false,tt)
  const dir=fix&&Math.cos(p.yaw-course.at(fix.d).yaw)
  return {course:course.name,dir,down:!!G.downed,gate:tt.index,unchanged:i===tt.index,elapsed:G.elapsed-t,
   runway:fix?course.gates[i].d-fix.d:0,guide:!!q.Trial.guidance(tt,p)}
 })
 console.log(scenario,result)
 assert(!result.down&&result.unchanged&&result.elapsed>0&&result.dir>.98&&result.runway>=9.9&&result.guide)
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
