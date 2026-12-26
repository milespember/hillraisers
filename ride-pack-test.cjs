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
const assert=require('node:assert/strict')
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
// Render with the live street simulation and a real audio clock.
await p.evaluate(()=>{
 const {audio,master}=q.mix
 window.ridingLog={visible:[],voices:[],pan:[],close:[],speeds:[],helmet:9,crashes:0}
 window.pcm=[]
 if(audio){
  const sink=audio.createScriptProcessor(2048,2,1)
  sink.onaudioprocess=e=>{
   const l=e.inputBuffer.getChannelData(0),r=e.inputBuffer.getChannelData(1)
   for(let i=0;i<l.length;i++)pcm.push(Math.round(32767*Math.max(-1,Math.min(1,(l[i]+r[i])*.5))))
  }
  master.connect(sink);sink.connect(audio.destination)
  window.sink=sink
 }
 let last=null
 function watch(){
  const a=q.player
  if(q.state.mode!=='ride'||q.state.elapsed>18)return
  if(q.radio.last!==last){
   last=q.radio.last
   if(last)ridingLog.voices.push([q.state.elapsed.toFixed(2),last.text,last.detail])
  }
  if(q.state.crashTimer>0)ridingLog.crashes++
  for(const b of q.squad){
   if(!b.root.visible)continue
   ridingLog.helmet=Math.min(ridingLog.helmet,q.dist(q.ctx.camera.position,b))
  }
  ridingLog.speeds.push(a.v)
  if(q.crewMix)ridingLog.pan.push(q.crewMix.voices.map(m=>m.pan.pan.value))
  ridingLog.close.push(q.squad.filter(b=>q.dist(b,a)<23).length)
  ridingLog.visible.push(q.squad.filter(b=>{
   let pos=b.root.position.clone();pos.y+=1.15;pos.project(q.ctx.camera)
   return b.root.visible&&q.dist(b,a)<29&&pos.z<1&&Math.abs(pos.x)<.96&&pos.y>-.42&&pos.y<1
  }).length)
  q.keys.KeyW=a.v<14
  if(q.state.elapsed>1.1&&q.state.elapsed<4.2)q.keys.Space=a.wheel<.61
  else delete q.keys.Space
  requestAnimationFrame(watch)
 }
 requestAnimationFrame(watch)
})
await p.waitForFunction(()=>q.state.elapsed>3.3,null,{timeout:35000})
await shot('rolling')
await p.waitForFunction(()=>q.state.elapsed>6.4,null,{timeout:35000})
await shot('lead')
await p.waitForFunction(()=>q.state.elapsed>9.9,null,{timeout:35000})
await shot('stretch')
await p.waitForFunction(()=>q.state.elapsed>14.8,null,{timeout:35000})
await shot('exchange')
const result=await p.evaluate(()=>{
 const r=ridingLog
 return {closestToCamera:r.helmet,framesDown:r.crashes,frameCount:r.visible.length,visible:r.visible.filter(v=>v).length/r.visible.length,
  two:r.visible.filter(v=>v>=2).length/r.visible.length,fast:Math.max(...r.speeds),voices:r.voices,
  angles:r.pan[80],pack:r.close.filter(x=>x===4).length/r.visible.length,traffic:q.ctx.traffic.cars.length}
})
console.log(result)
if(process.env.CLIP){
 const track=await p.evaluate(()=>{sink.disconnect();let pcmWave=new Int16Array(pcm),data=new Uint8Array(pcmWave.buffer),base=''
 for(let i=0;i<data.length;i+=8192)base+=String.fromCharCode(...data.subarray(i,i+8192))
 return [btoa(base),q.mix.audio.sampleRate]})
 require('fs').writeFileSync('review-'+track[1]+'.raw',Buffer.from(track[0],'base64'))
}
assert(result.fast>8&&result.voices.length>=2&&result.visible>.5)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
