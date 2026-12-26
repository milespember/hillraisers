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
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await click('hooligan');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.startLane={...q.player}
 window.go=(t,live=false)=>{
  for(let i=0;i<Math.round(30*t)&&q.state.mode==='ride';i++){
   q.frame(1/30,dt=>{if(live){q.ctx.time+=dt;for(const f of scoot.features)f.step?.(dt,q.ctx)}},true)
  }
 }
 window.show=()=>[q.state.elapsed.toFixed(2),q.state.level,q.state.searching,q.state.bust,q.cops.map(a=>[a.job,a.seen,q.dist(q.player,a).toFixed(1),a.v.toFixed(1),a.rate.toFixed(1)]),document.getElementById('tail').textContent]
 q.keys.ShiftLeft=q.keys.KeyA=true
 for(let i=0;i<180&&!q.state.level;i++)go(.1)
 if(!q.state.level)throw Error('No dispatch after 18 seconds of donuts')
 delete q.keys.ShiftLeft;delete q.keys.KeyA
 q.place(startLane,false)
 for(let i=0;i<150&&!q.cops.length;i++)go(.1)
})
console.log('Dispatched',await p.evaluate(()=>show()))
assert(await p.evaluate(()=>!!q.cops.length))
const before=await p.evaluate(()=>{
 for(let i=0;i<500&&q.state.bust<.69;i++)go(.1)
 return [q.state.mode,q.state.bust,q.state.arrestPhase,q.dist(q.player,q.cops[0])]
})
console.log('Before throttle',before)
assert.equal(before[2],'urgent')
const settled=phase=>p.waitForFunction(phase=>{
 const el=document.querySelector('#risk')
 return el.dataset.phase===phase&&getComputedStyle(el).opacity==='1'&&
  !el.getAnimations({subtree:true}).length
},phase,{timeout:8000})
await settled('urgent')
await shot('arrestLane')
assert(await p.isVisible('#gasKey')&&!await p.isVisible('#goal'))
assert.match(await p.textContent('#riskAction'),/20 mph/)
// A crew prompt can accompany the arrest warning. Both must stay readable.
if(await p.isVisible('#comms')){
 const warning=await p.locator('#risk').boundingBox(),radio=await p.locator('#comms').boundingBox()
 assert(warning.x+warning.width<radio.x||warning.y+warning.height<radio.y)
}
await key('q')
assert(await p.isDisabled('#calls button[value="3"]'))
await p.evaluate(()=>go(9))
assert.equal(await p.evaluate(()=>q.state.bust),before[1])
await key('Escape')
const after=await p.evaluate(()=>{
 q.keys.KeyW=true
 for(let i=0;i<16&&q.state.arrestPhase!=='release';i++)go(.1)
 const peak=q.state.bust
 go(.6)
 return [q.state.mode,peak,q.state.bust,q.state.arrestPhase,q.player.v]
})
console.log('After throttle',after)
assert.equal(after[3],'release')
assert(after[2]<after[1])
await settled('release')
await shot('arrestRelease')
await p.evaluate(()=>go(2.6))
assert(await p.evaluate(()=>q.state.mode==='ride'&&q.state.bust===0))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

