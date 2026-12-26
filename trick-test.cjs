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
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=(n,feather=false)=>{
  for(let i=0;i<n;i++){
   if(feather&&i%4===0){
    const b=q.player.balance,v=b?b.side+.16*b.rate:0
    q.keys.KeyD=v<-.17;q.keys.KeyA=v>.17
   }
   if(feather&&i%6===0)q.keys.Space=q.player.wheel<.61
   q.frame(1/30,()=>{},true)
  }
  const a=q.player,s=q.state
  return {angle:Math.round(a.wheel*180/Math.PI),v:a.v,time:s.wheelTime,gate:s.runCount,rep:s.rep,stunt:s.stunt,
    crash:s.crashTimer,display:balanceMeter.innerText,warning:alarm.innerText}
 }
 q.keys.KeyW=q.keys.Space=true
 for(let i=0;i<90&&q.player.wheel<.94;i++)run(1)
})
console.log('warning',await p.evaluate(()=>run(1)));await shot('trickDanger')
const crash=await p.evaluate(()=>run(14));console.log('loop',crash)
assert(crash.crash>0&&crash.time===0&&crash.gate===0)
assert(await p.evaluate(()=>{for(let i=0;i<180&&q.state.crashTimer;i++)run(1);return !q.state.crashTimer&&!q.player.wheel&&!q.keys.Space&&!q.player.balanceTime}))
const restart=async()=>{await key('Escape');await p.evaluate(()=>scoot.freeze=false);await click('reset');await ready();await p.evaluate(()=>{scoot.freeze=true;q.keys.KeyW=true})}
await restart()
const steady=await p.evaluate(()=>run(84,true));console.log('steady',steady);await shot('trickSteady')
assert(steady.time>1&&steady.gate===0&&!steady.crash)
if(!await p.evaluate(()=>document.body.classList.contains('riding')))await key('c')
const gate=await p.evaluate(()=>run(36,true));console.log('gate',gate);await shot('trickHelmet')
assert(gate.time>2.5&&gate.gate===1&&!gate.crash)
const down=await p.evaluate(()=>{q.keys.Space=false
 for(let i=0;i<57;i++){
  const b=q.player.balance,v=b&&q.player.wheel>=.39?b.side+.155*b.rate:0
  q.keys.KeyA=v>.17;q.keys.KeyD=v<-.17
  run(1)
 }
 return run(0)});console.log('down',down);await shot('trickDown')
console.log('nearest at set-down',await p.evaluate(()=>Math.min(...q.ctx.traffic.cars.map(a=>q.dist(q.player,a)))))
assert(!down.crash&&!down.angle&&down.stunt.includes('Clean set-down'))
await restart()
const saved=await p.evaluate(()=>{
 q.keys.Space=true;for(let i=0;i<90&&q.player.wheel<1;i++)run(1)
 q.keys.KeyX=true;delete q.keys.Space;run(6);delete q.keys.KeyX;return run(60,true)
})
console.log('save',saved);assert(saved.time>2&&!saved.crash)
await restart()
const spin=await p.evaluate(()=>{
 delete q.keys.KeyW;q.keys.ShiftLeft=q.keys.KeyA=true
 for(let i=0;i<98&&q.player.twist<Math.PI*2+.03;i++)run(1)
 const before=run(1);delete q.keys.ShiftLeft;delete q.keys.KeyA
 return [before,run(4),q.log.donuts]
})
console.log('circle',spin);assert(spin[1].stunt.includes('Donut')&&spin[2]===1)
await key('Escape');await p.evaluate(()=>scoot.freeze=false);await click('leave')
await key('m');await p.click('#startList button:nth-child(7)');await click('rideHere');await ready()
console.log('lean',await p.evaluate(()=>{
 scoot.freeze=true;q.keys.KeyW=true
 for(let i=0;i<160&&q.player.airTime<.13;i++)run(1)
 q.keys.KeyA=true;run(18);delete q.keys.KeyA
 for(let i=0;i<40&&q.player.air;i++)run(1)
 return [q.player.touch,q.player.airLean,run(2)]
}))
assert(await p.evaluate(()=>q.player.touch?.styled&&!q.state.crashTimer))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

