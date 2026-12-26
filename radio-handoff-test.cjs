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
// Delay both possible greeting banks while dispatch joins the queue.
let release
const gate=new Promise(r=>{release=r})
await page.route('**/bay/crew/live{0,3}.wav',async route=>{await gate;await route.continue()})
await startRide()
const opening=await page.evaluate(()=>{
 const r=q.radio
 r.cue('sent')
 r.tick(.5)
 return [r.last.name,r.last.text,r.recent.length]
})
assert.equal(opening[0],'startKeys')
assert.doesNotMatch(opening[1],/arrow|accelerate|steer/i)
assert.equal(opening[2],1)
release()
await page.waitForFunction(()=>q.radio.last?.onAir&&q.radio.talking)
const trace=await page.evaluate(async()=>{
 const r=q.radio,a=q.mix.audio,heard=[],stops=[]
 let last=a.currentTime,prev=null,start=last
 const stop=AudioBufferSourceNode.prototype.stop
 AudioBufferSourceNode.prototype.stop=function(when){
  if(this.trim)stops.push([r.last?.name,when])
  return stop.apply(this,arguments)
 }
 // Use the same real audio clock that drives the source, independent of FPS.
 while(a.currentTime-start<16){
  const now=a.currentTime
  r.tick(now-last);last=now
  const line=r.last
  if(r.talking&&line!==prev&&line?.onAir){
   heard.push({name:line.name,start:line.onAir,end:line.offAir})
   prev=line
   if(line.name==='sent')r.cue('ringWon')
   if(line.name==='ringWon')break
  }
  await new Promise(res=>setTimeout(res,24))
 }
 AudioBufferSourceNode.prototype.stop=stop
 return {heard,stops}
})
console.log(trace)
assert.deepEqual(trace.stops,[])
assert.deepEqual(trace.heard.map(c=>c.name),['startKeys','sent','ringWon'])
for(let i=1;i<trace.heard.length;i++)assert(trace.heard[i].start>=trace.heard[i-1].end)
// Pause a line, queue a warning, and resume from the same word.
await page.waitForTimeout(450)
await page.evaluate(()=>{
 const r=q.radio
 window.resumeTest={before:r.last.offAir-q.mix.audio.currentTime,plays:r.played}
 r.pause();r.cue('behind');r.resume()
})
await page.waitForFunction(()=>q.radio.talking&&q.radio.played>resumeTest.plays)
const resumed=await page.evaluate(()=>{
 const r=q.radio
 r.dismiss(['behind'])
 r.tick(.1)
 return [r.last.name,r.last.offAir-q.mix.audio.currentTime-resumeTest.before]
})
assert.equal(resumed[0],'ringWon')
assert(Math.abs(resumed[1])<.35)
await page.waitForFunction(()=>!q.radio.talking)
assert.equal(await page.evaluate(()=>{q.radio.tick(6);return q.radio.active}),false)
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
