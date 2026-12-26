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
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.ticks=n=>{for(let i=0;i<n;i++)q.frame(1/30,()=>{},true)}
 q.keys.KeyW=true;ticks(32)
})
await shot('driveNeutral')
const time=await p.evaluate(()=>q.state.elapsed)
await click('crewKey')
assert(await p.evaluate(()=>q.radio.menu&&q.ctx.paused))
await p.evaluate(()=>ticks(260))
assert.equal(await p.evaluate(()=>q.state.elapsed),time)
await shot('driveCrew')
await p.uncheck('#crewCaptions')
await p.click('#crewDetails summary')
assert(await p.isVisible('#transcript p'))
await key('Escape')
assert(await p.evaluate(()=>!q.radio.menu&&!q.ctx.paused&&q.state.mode==='ride'&&document.getElementById('comms').hidden&&localStorage.bay7_crewCaptions==='0'))
await key('q')
await click('crewBar')
assert(await p.evaluate(()=>!q.radio.menu&&!q.ctx.paused))
await p.evaluate(()=>ticks(8))
assert.equal(await p.locator('#offer,#pot,#duel').count(),0)
assert(!await p.isVisible('#comms'))
await key('q');await key('2')
assert(await p.evaluate(()=>q.radio.menu))
assert.equal(await p.locator('#calls button[value="2"]').count(),0)
await key('1')
assert(await p.evaluate(()=>!q.radio.menu&&q.life.ride.order==='pack'))
const sizes=[[1536,945],[1100,720],[1024,682],[1024,576],[1152,768],[1366,768],[1440,600],[1680,720],[1920,1080]]
for(const [width,height] of sizes){
 await p.setViewportSize({width,height})
 await shot('drive'+width)
 const bad=await p.evaluate(()=>{
  const boxes=['#goal','.cluster','#crewKey','#pause','#camBtn','#hud .deck','#goalTask'].map(sel=>[sel,document.querySelector(sel).getBoundingClientRect()]).filter(([s,r])=>r.width>0)
  return boxes.flatMap(([a,r],i)=>boxes.slice(i+1).filter(([b,s])=>s.left<r.right-1&&s.right>r.left+1&&s.top<r.bottom-1&&s.bottom>r.top+1).map(([b,s])=>a+' vs '+b))
 })
 console.log('Overlaps at',width,bad)
 if(bad.length)process.exitCode=1
}
await p.setViewportSize({width:1280,height:800})
await key('q')
await p.check('#crewCaptions')
await key('3')
assert(await p.evaluate(()=>q.life.ride.order==='show'))
await key('q')
await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
assert(await p.evaluate(()=>q.state.mode==='pausepanel'&&!q.radio.menu))
await click('resume')
assert(await p.evaluate(()=>q.state.mode==='ride'&&!q.ctx.paused))
console.log('Crew pause, history, keyboard, passive expiry and resume passed.')
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

