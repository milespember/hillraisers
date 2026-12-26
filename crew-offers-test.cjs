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

await p.evaluate(()=>{
 scoot.freeze=true
 // Start at the end of the quiet opening with a fresh stretch of road.
 q.radio.reset(true)
 q.G.elapsed=17
 Math.random=()=>.5
})

await p.keyboard.down('w')
await p.evaluate(()=>{
 for(let i=0;i<200;i++){
  if(q.player.v>9)q.player.v=9
  q.frame(1/30,()=>{},true)
 }
})
await p.keyboard.up('w')
await p.evaluate(()=>q.frame(1/30,()=>{},true))
assert.equal(await p.locator('#duel,#offer').count(),0)
assert(await p.evaluate(()=>!('invite' in q.life.ride)))
await p.keyboard.press('2')
await p.keyboard.down('w')
await p.keyboard.down('Space')
const rolling=await p.evaluate(()=>{
 for(let i=0;i<60&&q.state.wheelTime<.6;i++){
  if(i%5===0)q.keys.Space=q.player.wheel<.61
  q.frame(1/30,()=>{},true)
 }
 return [q.life.ride.order,q.state.wheelTime]
})
console.log('Rolling start',rolling)
assert.equal(rolling[0],'flow')
assert(rolling[1]>=.42)
await shot('ride-in')
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
