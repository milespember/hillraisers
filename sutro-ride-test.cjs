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
await page.keyboard.press('Enter');await page.waitForTimeout(650);await page.keyboard.press('Escape');await page.waitForTimeout(450);await page.keyboard.press('w')
await page.locator('#startList button').filter({hasText:'Mount Sutro'}).click()
await page.keyboard.press('Enter')
await page.waitForFunction(()=>q.state.mode==='ride'&&!q.pending&&q.ctx.world.settled(q.player.x,q.player.z,60),null,{timeout:60000})
await page.evaluate(()=>{scoot.freeze=true;window.start={...q.player}})
}
await startRide()
const result=await page.evaluate(()=>{
 const {player:p,G}=q;const output=[]
 for(const view of [1,0,2]){
  q.crash.reset();q.place(start,false);G.view=view;G.collisionTime=1.4;G.clock=G.elapsed=0;G.started=true;q.keys.KeyW=true;q.draw()
  const cam=G.camera,rot=cam.quaternion.clone(),trip=p.trip
  // Alternate short frames and stalls on the same steep grade.
  const steps=[1/60,1/24,1/60,.082,1/50,.012,1/30,1/60]
  let turn=0,frames=0
  for(let i=0;i<320&&G.elapsed<4.5;i++){
   q.frame(steps[i%steps.length],()=>{},true)
   if(G.downed)break
   turn=Math.max(turn,rot.angleTo(cam.quaternion))
   rot.copy(cam.quaternion)
   frames++
  }
  output.push({view,frames,distance:p.trip-trip,pitch:p.pitch,camPitch:p.camPitch,turnDegrees:turn*180/Math.PI})
 }
 return output
})
console.table(result)
for(const {frames,distance,pitch,camPitch,turnDegrees} of result){
 assert(frames>140&&distance>60,'expected a full descent to the steep grade')
 assert(pitch<-.13&&Math.abs(pitch-camPitch)<.035,'camera pitch did not follow the slope')
 assert(turnDegrees<2,'camera jumped between uneven frames')
}
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
