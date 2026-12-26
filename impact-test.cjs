const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict');
await ready()
assert.equal(await p.title(),'Hill Raisers SF · MP Games')
await key('Escape')
await key('t')
await p.waitForSelector('#trialList button')
await p.waitForTimeout(550)
assert.match(await p.textContent('#trialList button'),/\bmi\b/)
assert.match(await p.textContent('#elev'),/\bft\b/)
assert.match(await p.textContent('#scaleBar'),/\b(ft|mi)\b/)
await shot('courseUnits')
await key('Escape');await key('g');await key('Enter');await ready()
await p.waitForFunction(()=>q.radio.played>0)
await p.evaluate(()=>{
 scoot.freeze=true
 window.nextFrame=()=>q.frame(1/30,()=>{},true)
 q.keys.KeyW=true
 nextFrame()
 delete q.keys.KeyW
 for(let i=0;i<51;i++)nextFrame()
 window.impact=(kind)=>{
  const w=q.ctx.world,old=w.moving,bike=q.player
  // Put the same round solid used by moving traffic just past the nose.
  // Exercise collision resolution, knockdown, crew state and the live bank.
  const dx=Math.sin(bike.yaw),dz=-Math.cos(bike.yaw)
  const solid={kind,r:.8,x:bike.x+2*dx,z:bike.z+2*dz,y:bike.y}
  try{
   w.moving=new Set([solid])
   bike.v=18
   q.cityMove(bike,bike.x+.15*dx,bike.z+.15*dz,18,1/120)
  }finally{w.moving=old}
  nextFrame()
  q.hud()
  return [q.state.crashTimer,q.log.incidents,incidentTitle.textContent,incidentCause.textContent]
 }
})
assert.match(await p.textContent('#meters'),/\b(ft|mi)\b/)
const contacts=[]
for(const kind of ['car','car','tree']){
 // The voice channel serializes complete clips on the real audio clock.
 // Let the previous guide or quip finish before this next impact.
 await p.evaluate(()=>{for(let n=0;n<90&&q.G.collisionTime>0;n++)nextFrame()})
 await p.waitForFunction(()=>!q.radio.talking)
 await p.evaluate(()=>q.radio.tick(6))
 const [crash,count,title,cause]=await p.evaluate(k=>impact(k),kind)
 assert.equal(title,'Crash')
 assert.equal(cause,kind==='car'?'Traffic collision':'Tree impact')
 const [call,text]=await p.evaluate(()=>[q.radio.last?.name,q.radio.last?.text])
 console.log(kind,crash,call,text)
 assert(crash>0&&count===contacts.length+1)
 if(kind==='car')assert.equal(call,'carHit')
 else assert(['crash','checkIn'].includes(call))
 assert(!contacts.includes(text)&&!/\bSeven\b/i.test(text))
 contacts.push(text)
 await p.waitForFunction(()=>q.radio.talking)
 assert.equal(await p.textContent('#words'),text)
 if(count===1)await shot('impact')
 assert(await p.evaluate(()=>{
  const name=q.radio.last?.name,text=q.radio.last?.text
  for(let i=0;i<25;i++)nextFrame()
  const one=q.radio.last?.text===text&&q.radio.recent.filter(c=>c.name===name&&c.text===text).length===1
  for(let i=0;i<99;i++)nextFrame()
  return one&&!q.state.crashTimer
 }))
}
const quips=await p.evaluate(()=>Array.from({length:20},()=>q.radio.take('carHit')))
for(let i=0;i<20;i++){
 const c=quips[i],batch=quips.slice(i,i+10)
 if(i<19)assert.notEqual(c.text,quips[i+1].text)
 if(i<11&&new Set(batch.map(c=>c.text)).size===10){
  assert.equal(new Set(batch.map(c=>c.id)).size,4)
 }
}
assert.equal(new Set(quips.map(c=>c.text)).size,10)
assert.equal(new Set(quips.map(c=>c.id)).size,4)
assert.deepEqual(errors,[]);assert.equal(external.size,0)
console.log('Car and tree contacts, all four voices, ten vehicle quips and imperial distances passed')
}finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
