// Render the real receiver graph without a device, a server or the city.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const code=require('node:fs').readFileSync(__dirname+'/src/headset.js','base64')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  const page=await browser.newPage()
  for(const rate of [44100,48000]){
   const results=await page.evaluate(async({code,rate})=>{
    const {playHeadset}=await import('data:text/javascript;base64,'+code)
    async function render(settings){
     const ctx=new OfflineAudioContext(2,rate,rate)
     const buffer=ctx.createBuffer(1,rate,rate),pcm=buffer.getChannelData(0)
     // Check the speech band, then treble, then just the keyed mic.
     for(let i=0;i<rate*.4;i++){
      const hz=i<rate*.2?1600:5000
      pcm[i]=.12*Math.sin(2*Math.PI*hz*i/rate)
     }
     const src=playHeadset(ctx,buffer,ctx.destination,{when:.1,from:0,duration:.7,volume:.75,pan:-.5,...settings})
     if(settings.pause){
      src.trim.gain.setTargetAtTime(0,.22,.007)
      src.stop(.255)
     }
     const rendered=await ctx.startRendering()
     function rms(at,side=0){
      const samples=rendered.getChannelData(side).subarray(rate*at,rate*(at+.08))
      return Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)
     }
     return {before:rms(0),speech:rms(.16),right:rms(.16,1),high:rms(.36),noise:rms(.6),after:rms(.88)}
    }
    return Promise.all([{}, {scan:true}, {lesson:true}, {pause:true}, {volume:0}].map(render))
   },{code,rate})
   const [crew,pd,guide,paused,muted]=results
   for(const r of results)assert(r.before===0&&r.after<1e-6)
   for(const r of [crew,pd,guide]){
    assert(r.speech>.05&&r.speech>2*r.right&&r.high<r.speech*.5)
    assert(r.noise>0&&r.noise<r.speech*.1)
   }
   assert(pd.high<crew.high&&crew.high<guide.high)
   assert(pd.noise>crew.noise&&crew.noise>guide.noise)
   assert(paused.speech>.05&&paused.high<1e-6&&paused.noise<1e-6)
   assert(Object.values(muted).every(x=>x===0))
   console.log(rate+' Hz radio bandwidth, pan, noise gate, pause and mute passed')
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
