const {chromium}=require('playwright');
const url=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(url))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(url+'#inspect');
const assert=require('node:assert/strict')
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.waitForFunction(()=>q.radio.played>=1)
assert(await p.evaluate(()=>q.G.soundBus.samples.ready),'Ride effects failed to decode')
await p.evaluate(()=>{
 const {audio,master}=q.mix
 window.samples=[]
 const sink=audio.createScriptProcessor(2048,2,1)
 sink.onaudioprocess=e=>{
  let l=e.inputBuffer.getChannelData(0),r=e.inputBuffer.getChannelData(1)
  for(let i=0;i<l.length;i++)samples.push(Math.round(32767*Math.max(-1,Math.min(1,(l[i]+r[i])*.5))))
 }
 master.connect(sink);sink.connect(audio.destination)
 window.sink=sink
 window.advance=(s,stunt=false)=>{
  for(let i=0;i<Math.round(s*30);i++){
   if(stunt&&i%4===0){
    const b=q.player.balance,v=b?b.side+.16*b.rate:0
    q.keys.KeyD=v<-.17;q.keys.KeyA=v>.17
   }
   if(stunt&&i%6===0)q.keys.Space=q.player.wheel<.61
   q.frame(1/30,()=>{},true)
  }
 }
 window.startLane={...q.player}
 window.out=()=>[q.radio.played,q.radio.last?.id,q.radio.last?.text,q.radio.last?.detail,q.life.ride.near,q.state.heat]
})
assert.equal(await p.locator('#calls button[value="5"]').count(),0)
await key('5')
assert(await p.evaluate(()=>q.radio.last?.id!==4))
await shot('channel')
const starts=await p.evaluate(()=>q.radio.played)
await key('q')
await p.waitForTimeout(180)
assert(await p.evaluate(()=>!q.radio.talking&&q.radio.menu))
await key('q')
await p.waitForFunction(n=>q.radio.played>n&&q.radio.talking,starts,{timeout:5000})
console.log('Paused and resumed voice')
await p.waitForTimeout(2150)
await p.evaluate(()=>{
 scoot.freeze=true;q.keys.KeyW=true
 advance(3.8,true)
})
await shot('tandem')
console.log('tandem',await p.evaluate(()=>[out(),q.state.stunt,q.state.wheelTime,q.radio.recent.map(a=>a.text)]))
const engines=await p.evaluate(()=>q.crewMix.voices.map(m=>[m.pan.pan.value,m.gain.gain.value,m.src.playbackRate.value]))
console.log('engines',engines)
assert(engines.every(m=>m[1]>0&&m[2]>.55))
assert(engines.some(m=>m[0]>.1)&&engines.some(m=>m[0]<-.1))
await p.waitForTimeout(2000)
await p.evaluate(()=>{delete q.keys.Space;delete q.keys.KeyA;delete q.keys.KeyD;advance(1.6);q.radio.dismiss()
 // Reproduce a separation at speed without teleporting the rider.
 for(let i=0;i<2;i++){
  const b=q.squad[i],p=q.player
  b.x=p.x-(33+5*i)*Math.sin(p.yaw);b.z=p.z+(33+5*i)*Math.cos(p.yaw)
  b.v=7;b.nextLook=0;b.stuck=b.waiting=0;b.follow=null
 }
 advance(1.68)
})
console.log('separation',await p.evaluate(()=>[out(),q.life.ride.away]))
await shot('gap');await p.waitForTimeout(1750)
assert(await p.evaluate(()=>q.life.ride.away))
await p.evaluate(()=>{delete q.keys.KeyW;q.keys.KeyS=true;advance(.7);delete q.keys.KeyS})
await shot('form')
console.log('Auto-regroup',await p.evaluate(()=>q.life.ride.order))
assert(await p.evaluate(()=>q.life.ride.order==='pack'))
console.log('regroup',await p.evaluate(()=>{advance(4);return [out(),q.squad.map(a=>Math.round(q.dist(a,q.player)))]}))
await p.evaluate(()=>{
 q.place(startLane,false);q.resetActors();q.keys.ShiftLeft=q.keys.KeyA=true
 // Hold the simulation at dispatch. Web Audio runs in real time even
 // when the test fast-forwards through a lesson and the heat warnings.
 for(let i=0;i<160&&!q.wanted.active;i++)advance(.1)
})
await p.waitForFunction(()=>{
 q.radio.tick(.03)
 return q.radio.last?.name==='sent'&&q.radio.talking
},null,{polling:30,timeout:15000})
await p.evaluate(()=>{
 delete q.keys.ShiftLeft;delete q.keys.KeyA;q.place(startLane,false)
 // Ride away from the first unit so we can check the intercom mid-pursuit.
 q.keys.KeyW=true
 for(let i=0;i<120&&!q.cops.length;i++)advance(.1)
})
console.log('pursuit',await p.evaluate(()=>[out(),q.radio.recent.map(c=>c.text),q.cops.length]))
assert(await p.evaluate(()=>q.radio.recent.some(c=>c.name==='sent')))
await shot('alert')
await p.waitForTimeout(2250);await p.evaluate(()=>advance(2.8))
await shot('pursuit');await p.waitForTimeout(2200)
await p.evaluate(()=>advance(3.35))
console.log('Spontaneous proximity call',await p.evaluate(()=>[out(),q.radio.last?.name,q.state.arrestPhase]))
assert(await p.evaluate(()=>q.cops.length>0&&q.radio.recent.some(c=>c.id===4)&&document.getElementById('patrolStreet').textContent!==''))
assert(await p.evaluate(()=>q.state.searching||!['lost','quiet'].includes(q.radio.last?.name)))
await shot('scan');await p.waitForTimeout(2150)
await key('q')
assert(await p.evaluate(()=>q.radio.menu&&document.getElementById('channelDetail').textContent.length>0))
await shot('crew-on-call')
await p.waitForTimeout(380)
assert(await p.evaluate(()=>q.crewMix.voices.every(m=>m.gain.gain.value<.002)))
await key('q')
await key('Escape');await p.evaluate(()=>{scoot.freeze=false});await click('leave')
await key('w');await key('Enter');await ready()
assert(await p.evaluate(()=>!q.radio.active&&!q.radio.talking&&q.playMode==='free'))
console.log('pause and free ride silent')
if(process.env.CLIP){
 const track=await p.evaluate(()=>{sink.disconnect();let pcm=new Int16Array(samples),data=new Uint8Array(pcm.buffer),base=''
 for(let i=0;i<data.length;i+=8192)base+=String.fromCharCode(...data.subarray(i,i+8192))
 return [btoa(base),q.mix.audio.sampleRate]})
 require('fs').writeFileSync('review-'+track[1]+'.raw',Buffer.from(track[0],'base64'))
}
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
