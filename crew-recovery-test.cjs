const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/'
;(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict')
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.go=n=>{for(let i=0;i<n;i++)q.frame(1/30,()=>{},true)}
 q.keys.KeyW=true;go(58)
})
await key('r')
const check=await p.evaluate(()=>{
 const a=q.player
 const starts=q.squad.map(b=>[b.x,b.z,b.yaw])
 let helmet=90,turn=0,reverse=0
 for(let i=0;i<36;i++){
  go(1)
  q.squad.forEach((b,j)=>{
   const [x,z,yaw]=starts[j]
   helmet=Math.min(helmet,q.dist(b,q.ctx.camera.position))
   turn=Math.max(turn,Math.abs(b.yaw-yaw))
   reverse=Math.min(reverse,(b.x-x)*Math.sin(yaw)-(b.z-z)*Math.cos(yaw))
  })
 }
 return {helmet,turn,reverse,down:q.state.crashTimer,crew:q.squad.map(b=>[b.state,b.v])}
})
console.log(check);await shot('waiting')
assert(check.down>0&&check.helmet>1.25&&check.turn<.6&&check.reverse>-.6)
await p.evaluate(()=>go(87))
await shot('back')
assert(await p.evaluate(()=>!q.state.crashTimer&&q.squad.every(b=>Number.isFinite(b.v))))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
