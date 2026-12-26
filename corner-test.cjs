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
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 const a=q.player
 window.corner=(start,end)=>{
  for(let i=start;i<end;i++){
   q.keys.KeyW=i<229||i>=280
   q.keys.KeyA=i>=200&&i<280
   q.keys.KeyX=i>=229&&i<280
   q.keys.KeyD=i>=280&&i<298
   q.frame(1/120,()=>{},true)
  }
  return {mph:a.v*2.237,slip:a.slip*57.3,heading:a.yaw,angle:a.lean*57.3,stunt:q.state.stunt,chain:q.log.chain,crash:q.state.crashTimer}
 }
})
console.log('apex',await p.evaluate(()=>corner(0,279)));await shot('slideApex')
const exit=await p.evaluate(()=>corner(279,334));console.log('exit',exit);await shot('slideExit')
assert(exit.chain.includes('slide')&&!exit.crash)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

