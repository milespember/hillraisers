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
const startRide=async()=>{
await page.goto(base+'#inspect',{waitUntil:'domcontentloaded'})
await page.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
await page.keyboard.press('Enter');await page.waitForTimeout(600);await page.keyboard.press('Escape');await page.waitForTimeout(450);await page.keyboard.press('g');await page.waitForTimeout(500)
await page.evaluate(()=>{window.seed=n=>{Math.random=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)};seed(4224)})
await page.keyboard.press('Enter');await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending,null,{timeout:30000})
await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
console.log('Ready',await page.evaluate(()=>[q.meet.name,q.race.leg.total,q.ctx.traffic.cars.length]))
}
await startRide()
// Exercise a real checkpoint in both camera views. The other browser test
// covers the complete series, including both donut stages and Getaway.
await page.evaluate(()=>{
 const {x,z,gate:{dx,dz}}=q.meet
 window.pos=d=>({x:x-d*dx,z:z-d*dz,yaw:Math.atan2(dx,-dz)})
 q.place(pos(25));scoot.freeze=false
})
await page.waitForFunction(()=>!q.pending&&scoot.ready,null,{timeout:45000})
await page.evaluate(()=>{
 scoot.freeze=true
 q.ctx.traffic.cars.splice(0);q.clearCops()
 q.G.started=true;q.G.flash=0
 window.begin=(d,v,view)=>{
  q.G.keys={};q.G.view=view
  q.place(pos(d),false);q.player.v=v
  q.navigate()
  for(let i=0;i<5;i++)q.draw(.05)
  q.hud()
  return [ringTitle.textContent,ringMove.textContent,ringTask.hidden,q.G.waypoint.visible]
 }
 window.ride=n=>{
  for(let i=0;i<n&&q.race.stage===1;i++)q.step(1/120)
  q.draw();q.hud()
  return [q.meet.misses,q.G.meetCount,ringTitle.textContent,q.G.crashTimer]
 }
})
for(const view of [0,1]){
 const tip=await page.evaluate(view=>begin(25,12,view),view)
 assert.deepEqual(tip,['Wheelie through the gate','Space to lift',false,true])
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'approach'+view+'.jpg'})
 const near=await page.evaluate(view=>begin(12,12,view),view)
 assert.equal(near[1],'Hold Space')
 const miss=await page.evaluate(()=>ride(160))
 console.log('Flat crossing',view,miss)
 assert.deepEqual(miss,[view+1,0,'Turn back',0])
}
const reminder=await page.evaluate(()=>begin(25,13,1))
assert.match(reminder[1],/just before the posts/)
await page.evaluate(()=>begin(14,13,1))
await page.keyboard.down('ArrowUp');await page.keyboard.down('Space')
const clear=await page.evaluate(()=>ride(150))
assert.equal(clear[1],1)
assert.equal(clear[3],0)
await page.keyboard.up('Space');await page.keyboard.up('ArrowUp')
console.log('Two misses, cue timing, reminder and checkpoint recovery passed')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
