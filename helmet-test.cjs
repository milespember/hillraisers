const {chromium}=require('playwright');
const url=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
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
// A greeting, no driving lesson or wheelie lecture while stationary.
assert.equal(await p.evaluate(()=>q.radio.last.name),'startKeys')
assert.deepEqual(await p.locator('#nextAction kbd').allTextContents(),[])
assert(await p.isHidden('#hint'))
await shot('start')
await p.waitForFunction(()=>!q.radio.talking)
await p.waitForTimeout(1200)
assert.deepEqual(await p.evaluate(()=>q.radio.recent.map(r=>r.name)),['startKeys'])
assert.equal(await p.evaluate(()=>q.G.started),false)
await key('Escape');await click('reset');await ready()
assert(await p.evaluate(()=>q.radio.last.name==='startKeys'&&!/\b[WASD]\b/.test(q.radio.last.text)))
console.log('Restart',await p.evaluate(()=>q.radio.last.text))
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=(frames,live=false)=>{
  for(let i=0;i<frames&&q.state.mode==='ride';i++){
   q.frame(1/30,dt=>{if(live){q.ctx.time+=dt;for(const f of scoot.features)f.step?.(dt,q.ctx)}},true)
  }
 }
 window.atStart={...q.player}
 window.stats=()=>[q.state.elapsed.toFixed(2),q.state.mode,q.state.heat.toFixed(1),heatPanel.dataset.trend,
  q.radio.last?.name,q.player.v.toFixed(1),q.state.searching,q.cops.map(a=>[a.job,a.seen,
  q.dist(a,q.player).toFixed(1),a.v.toFixed(1)]),[...document.querySelectorAll('.rearTag:not([hidden])')].map(m=>m.textContent)]
 q.keys.ShiftLeft=q.keys.ArrowLeft=true
 run(96)
})
console.log('Rising',await p.evaluate(()=>stats()))
await shot('rise')
assert.equal(await p.evaluate(()=>heatPanel.dataset.trend),'up')
await p.evaluate(()=>{
 delete q.keys.ShiftLeft;delete q.keys.ArrowLeft
 q.place(atStart,false)
 // Traffic is frozen during these frames. A car stuck behind the bike
 // would keep awarding a traffic block and prevent the heat cooldown.
 const cars=q.ctx.traffic.cars,parked=cars.splice(0)
 // Wait past the five-second quiet period at 30 frames per second.
 try{run(165);if(q.G.blockTime)throw Error('Still blocking traffic')}
 finally{cars.push(...parked)}
})
console.log('Cooling',await p.evaluate(()=>stats()))
await shot('cool')
assert.equal(await p.evaluate(()=>heatPanel.dataset.trend),'down')
assert.equal(await p.evaluate(()=>getComputedStyle(heatValue).color),'rgb(97, 245, 212)')
await p.evaluate(()=>{
 q.keys.ShiftLeft=q.keys.ArrowLeft=true
 for(let j=0;j<660&&!q.wanted.active;j++)run(1)
 delete q.keys.ShiftLeft;delete q.keys.ArrowLeft;q.place(atStart,false)
 for(let j=0;j<410&&!q.cops.length;j++)run(1)
 run(6)
})
console.log('Police',await p.evaluate(()=>stats()))
await shot('behind')
assert(await p.isVisible('#heatValue'))
assert(await p.evaluate(()=>q.state.level===1&&q.state.heat>=40&&q.state.heat<62&&document.querySelectorAll('#tiers .live').length===1))
assert(await p.evaluate(()=>q.cops.length&&document.querySelector('.rearTag.unit:not([hidden])')))
await p.setViewportSize({width:1024,height:576})
await p.evaluate(()=>run(2));await shot('minimum')
assert(await p.evaluate(()=>{
 const tags=[...document.querySelectorAll('.rearTag:not([hidden])')].map(m=>m.getBoundingClientRect()).sort((a,b)=>a.x-b.x)
 return tags.every((m,i)=>m.x>0&&m.right<=innerWidth&&tags.slice(0,i).every(a=>m.x>=a.right||m.bottom<=a.y||m.y>=a.bottom))
}))
await p.setViewportSize({width:1280,height:800})
await p.evaluate(()=>{q.keys.KeyB=true;run(3)})
assert(await p.evaluate(()=>rear.hidden))
await p.evaluate(()=>{delete q.keys.KeyB;run(3);q.keys.ArrowUp=true})
const captured=new Set()
for(let j=0;j<40;j++){
 const state=await p.evaluate(()=>{
  for(let k=0;k<10;k++){
   q.player.v=Math.min(q.player.v,13)
   run(1,true)
  }
  return stats()
 })
 const role=state[7][0]?.[0]
 if(state[4]==='cut'&&!captured.has('warning')){
  captured.add('warning');await shot('cutoff-warning')
 }
 if(!(j%4)||!captured.has(role))console.log('Ride',JSON.stringify(state))
 if(role&&!captured.has(role)){captured.add(role);await shot('drive-'+role)}
 if(state[4]==='cut'||role==='cut'){await p.evaluate(()=>{for(let i=0;i<39;i++){q.player.v=Math.min(13,q.player.v);run(1,true)}});await shot('merge');break}
 if(state[1]!=='ride'||!role)break
}
console.log('Moves',[...captured])
await p.evaluate(()=>{delete q.keys.ArrowUp;scoot.freeze=false})
console.log('errors',errors.slice(0,4))
assert.deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
