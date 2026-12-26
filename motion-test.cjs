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
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await click('hooligan');await key('Enter');await ready()
await p.waitForTimeout(450)
await p.evaluate(()=>{
 scoot.freeze=true
 window.changes=[]
 document.addEventListener('transitionrun',e=>{
  if(e.propertyName==='opacity'&&['overlay','hud','pausepanel','mapPanel','settings'].includes(e.target.id))
   changes.push(e.target.id+(e.target.hidden?' out':' in'))
 })
})
await key('Escape');await p.waitForTimeout(350)
await click('rideSettings');await p.waitForTimeout(320)
await key('Escape');await p.waitForTimeout(320)
await key('Escape');await p.waitForTimeout(350)
await key('m');await p.waitForTimeout(330);await key('Escape');await p.waitForTimeout(350)
const motion=await p.evaluate(()=>changes)
console.log('Transitions',motion)
for(const name of ['overlay','pausepanel','mapPanel','settings','hud']){
 assert(motion.includes(name+' in')&&motion.includes(name+' out'),name)
}
for(let i=0;i<3;i++){await key('Escape');await key('Escape')}
await p.waitForTimeout(330)
assert(await p.evaluate(()=>q.state.mode==='ride'&&!q.ctx.paused&&getComputedStyle(overlay).display==='none'))
await p.emulateMedia({reducedMotion:'reduce'})
await key('Escape')
await p.waitForTimeout(220)
assert(await p.evaluate(()=>getComputedStyle(pausepanel).opacity==='1'&&getComputedStyle(pausepanel).translate==='none'))
await click('resume')
assert(await p.evaluate(()=>!q.ctx.paused&&q.state.mode==='ride'))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

