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
await ready();await click('startGame');await key('Escape');
await click('opts');await shot('preferences');
await p.click('#sky [data-index="1"]');
await p.click('#fogMode [data-index="2"]');await p.click('#balance [data-index="1"]');
await p.click('#layout [data-index="1"]');
await click('done');await key('m');
await p.fill('#find','Powell & Market');await key('Enter');
assert.match(await p.textContent('#spotName'),/Powell.*Market/);await click('flip');await shot('findStreet');
await click('rideHere');await ready();await shot('free');
console.log('free',await p.evaluate(()=>[q.playMode,q.player.x,q.player.z,q.ctx.hour,q.squad.map(a=>a.root.visible)]));
assert(await p.evaluate(()=>q.playMode==='free'&&q.ctx.crewTraffic.length===0&&!q.cops.length));
await key('m');await p.fill('#find','California & Powell');await key('Enter');
assert(await p.evaluate(()=>!q.pin));await click('rideHere');
assert(await p.evaluate(()=>!!q.pin&&q.path.length>0));await key('m');await click('clear');await key('Escape');
await p.evaluate(()=>{
 scoot.freeze=true;q.keys.ShiftLeft=q.keys.KeyD=true;
 for(let i=0;i<460;i++)q.frame(1/30,()=>{},true)
 scoot.freeze=false
});
assert(await p.evaluate(()=>!q.cops.length&&!q.state.heat&&q.state.elapsed>15));
await key('Escape');await click('rideSettings');await p.click('#sky [data-index="0"]');await p.click('#fogMode [data-index="0"]');await p.click('#layout [data-index="0"]');await click('done');await click('pickTrial');
await p.click('[data-group="1"]');await p.click('#trialList button:nth-child(3)');await shot('sunsetLoop');
await p.click('[data-group="0"]');await click('rideHere');await ready();
await key('m');const t=await p.evaluate(()=>q.tt.count);
await p.waitForTimeout(550);assert.equal(t,await p.evaluate(()=>q.tt.count));await key('Escape');
await p.evaluate(()=>{
 scoot.freeze=true;
 window.runRace=(pace)=>{
  let clock=q.tt.count;
  for(let i=0;i<Math.ceil(clock*120)+1;i++)q.step(1/120);
  const {gates}=q.tt.course;
  q.place(gates.at(-1),false);q.step(1/120);
  if(q.tt.index!==0)throw Error('Missed gates must not count');
  for(const [i,g] of gates.entries()){
    for(let k=0;k<pace;k++)q.step(1/120);
    q.place(g,false);q.player.y=g.deck?g.y:q.player.y;
    q.step(1/120);if(q.tt.index!==i+1)throw Error('gate '+i)
  }
 };
 runRace(820);scoot.freeze=false
});
await shot('ttFinish');await click('retry');await ready();
await p.evaluate(()=>{scoot.freeze=true;runRace(780);scoot.freeze=false});
await shot('pb');
assert(await p.evaluate(()=>q.state.mode==='results'&&document.getElementById('delta').innerText.includes('Personal best')&&JSON.parse(localStorage[q.tt.course.key.replace(/^/,'bay7_')]).length===2));
await click('rideOn');await ready();assert.equal(await p.evaluate(()=>q.playMode),'free');
await key('Escape');await click('leave');await key('g');await key('Enter');await ready();
await p.keyboard.down('w');await p.waitForTimeout(750);await p.keyboard.up('w');await shot('crew');
assert(await p.evaluate(()=>q.playMode==='hooligan'&&q.state.started&&q.ctx.crewTraffic.length===4));
await key('Escape');await click('finish');await click('exit');await key('t');
await shot('trialSaved');
console.log('courses',await p.evaluate(()=>q.library.map(c=>[c.name,c.gates.length,Math.round(c.distance)])));
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
