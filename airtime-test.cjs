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
await click("startGame");await click("skipFilm");await ready();await key('m');await p.click('#startList button:nth-child(7)');await click('rideHere');await ready();
if(!await p.evaluate(()=>document.body.classList.contains('riding')))await key('c');
await p.evaluate(()=>{
 scoot.freeze=true;
 window.run=(n=1)=>{for(let j=0;j<n;j++)q.frame(1/60,()=>{},true)};
 window.test=()=>{const a=q.player;return [a.v,a.pitch,a.lift,a.airTime,a.wheel,a.peak,a.touch,q.state.crashTimer]};
 run(6)
});
await shot('before');
await p.keyboard.down('w');
console.log('launch',await p.evaluate(()=>{
 for(let i=0;i<330&&q.player.airTime<.12&&!q.state.crashTimer;i++)run();return test()
}));await shot('takeoff');
console.log('mid',await p.evaluate(()=>{run(29);return test()}));await shot('float');
console.log('end',await p.evaluate(()=>{for(let i=0;i<88&&q.player.air;i++)run();run(5);return test()}));await shot('landed');
await p.keyboard.down('Space');
console.log('wheel',await p.evaluate(()=>{run(45);delete q.keys.Space;run(12);return test()}));await shot('mono');

const assert=require('node:assert/strict');
assert(await p.evaluate(()=>q.player.touch.clean&&q.player.touch.distance>20&&q.player.touch.seconds>1&&q.state.heat===0));
assert(!await p.locator('#speed').isVisible());
await p.keyboard.up('Space');await p.keyboard.up('w');
const tests=await p.evaluate(()=>{
 const start=q.starts[6][1],a=q.player;
 const jump=(speed,action)=>{
  q.place(start,false);a.v=speed;
  let mid,top=0;
  for(let i=0;i<840&&!a.touch&&!q.state.crashTimer;i++){
   const brake=action==='brake'&&a.air;
   q.keys.KeyW=!brake;q.keys.KeyX=brake;
   q.keys.KeyD=a.air&&action==='lean';
   q.step(1/120);
   top=Math.max(top,a.lift);
   if(a.airTime>.55&&!mid)mid=[a.pitch,a.lean];
  }
  return {speed,action,mid,top,clean:a.touch?.clean,time:a.touch?.seconds,crash:q.state.crashTimer}
 };
 return [jump(0,'gas'),jump(0,'brake'),jump(0,'lean'),jump(26,'gas')]
});
console.log('Controls',tests);
assert(tests[0].clean&&!tests[1].clean&&tests[0].mid[0]>tests[1].mid[0]+.1);
assert(tests[2].mid[1]<-.24);
assert(tests[3].time>tests[0].time);
await p.evaluate(()=>scoot.freeze=false);
await key("Escape");await click("leave");await key('g');await key('Enter');await ready();
console.log('Hooligan',await p.evaluate(()=>{
 scoot.freeze=true;q.keys.KeyW=true;
 for(let i=0;i<355&&!q.player.touch&&!q.state.crashTimer;i++)run();
 run(4);
 return [q.log.air,q.player.touch?.seconds,q.state.rep,q.state.crashTimer]
}));
assert(await p.evaluate(()=>q.log.air===q.player.touch?.seconds&&q.state.rep>400));
await shot("jumpCrew");await key("Escape");await click("finish");
assert(await p.evaluate(()=>JSON.parse(localStorage.bay7_records).air>1));

console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
