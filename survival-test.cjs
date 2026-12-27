const base=process.env.GAME_URL||'http://127.0.0.1:8642/';
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(base))external.add(r.url().slice(0,100))});

const assert=require('node:assert/strict');
p.on('pageerror',e=>console.log('error',e.stack.slice(0,420)));
await p.goto(base+'#inspect');
await p.locator('#start:enabled').waitFor({timeout:55000});await p.click('#startGame');await p.click('#skipFilm');await p.click('#hooligan');await p.click('#crewHere');
await p.waitForFunction(()=>scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:25000});
const shot=async path=>{await p.waitForTimeout(480);await p.screenshot({path:path+'.jpg',quality:94})};
await p.evaluate(()=>{
 scoot.freeze=true;
 window.go=(seconds=1)=>{
   for(let i=0;i<seconds*30&&q.state.mode==='ride';i++){
     q.frame(1/30,()=>{},true)
   }
 };
 window.check=()=>[q.state.mode,q.state.elapsed.toFixed(2),q.state.heat.toFixed(1),q.state.rep.toFixed(),q.cops.length,q.state.searching,q.state.bust.toFixed(2),q.meet.name,q.meet.brief.name,q.log.card?.id,q.log.trace.length,q.log.distance.toFixed()];
});
const press=k=>p.keyboard.press(k);
const result=await p.evaluate(()=>[q.meet.name,q.meet.kind]);
await press('e');
assert.notEqual(await p.evaluate(()=>q.meet.name),result[0]);
console.log('Meetups',result,await p.evaluate(()=>[q.meet.name,q.meet.kind]));
// Turn left into the open lane. A right-hand donut here can clip the curb or queue.
await p.keyboard.down('Shift');await p.keyboard.down('a');
await p.evaluate(()=>{window.staging={...q.player};for(let i=0;i<120&&!q.wanted.active;i++)go(.1)});await p.keyboard.up('a');await p.keyboard.up('Shift');
let spawn=await p.evaluate(()=>{
 q.place(staging,false);
 for(let n=0;n<450&&!q.cops.length;n++)go(.033);
 const a=q.cops[0],p=q.player;
 if(!a)throw Error('No unit after dispatch');
 return {distance:q.dist(p,a),visible:q.inCamera(a),ahead:(a.x-p.x)*Math.sin(p.yaw)-(a.z-p.z)*Math.cos(p.yaw),state:check()};
});
console.log('Dispatch',spawn);assert(spawn.distance>30&&!spawn.visible&&spawn.ahead<0);
await p.evaluate(()=>{for(let i=0;i<100&&!q.state.engaged;i++)go(.1);go(.4)})
assert(await p.evaluate(()=>q.state.engaged&&q.state.level===1))
await shot('dispatch');
const lost=await p.evaluate(()=>{
 // Place the test rider on a street beyond visual range and verify that
 // the cruiser doesn't receive any further location updates.
 const a=q.cops[0],r=q.roads.filter(s=>s.main&&!s.fw&&!s.bridge&&s.r>4&&s.l>22&&q.dist(s,q.player)<255);
 const hidden=r.map(s=>q.on(s,s.l*.5)).find(z=>q.dist(z,a)>194&&q.dist(z,a)<260&&q.ctx.world.free(z.x,z.z,z.y));
 const initial={x:a.x,z:a.z};
 if(!hidden)throw Error('No test location');
 q.place(hidden,false);go(.2);
 if(q.state.searching)throw Error('No grace on lost sight')
 const memory=q.lastSeen,oldX=memory.x,oldZ=memory.z;
 go(1);
 const maxTravel=q.dist(a,initial);go(1.5)
 return {maxTravel,search:q.state.searching,stable:q.lastSeen.x===oldX&&q.lastSeen.z===oldZ,range:q.dist(q.player,q.lastSeen)};
});
console.log('Search',lost);assert(lost.search&&lost.stable&&lost.range>65&&lost.maxTravel<40);
await shot('search');
assert(await p.evaluate(()=>risk.dataset.phase==='search'&&riskTime.textContent&&goal.hidden&&gasKey.hidden));
const resultHeat=await p.evaluate(()=>{
 const start=q.state.heat
 go(7)
 if(q.state.escapes||!q.state.searching)throw Error('Search ended too soon')
 const middle=q.state.heat
 go(9)
 return [start,middle,q.state.heat]
})
console.log('Escape',resultHeat)
assert(resultHeat[0]>resultHeat[1]&&resultHeat[1]>resultHeat[2]&&resultHeat[2]===24)
await shot('residual')
assert.equal(await p.evaluate(()=>q.state.escapes),1);
await press('Escape');await p.click('#finish');await shot('logged');
assert.equal(await p.innerText('#outcome').then(v=>v.toLowerCase()),'ride logged');
await p.click('#tracePlay');
await p.waitForFunction(()=>!document.getElementById('traceDot').hidden&&Number(document.getElementById('seekRide').value)>.12);
await p.click('#tracePlay');
await p.focus('#seekRide');await press('ArrowRight');
await p.setViewportSize({width:1024,height:650});await shot('smallLog');
console.log('UI',await p.evaluate(()=>[over.clientHeight,over.scrollHeight,rideMap.clientWidth,rideMap.clientHeight]));
await p.setViewportSize({width:1280,height:800});
await press('Enter');
await p.evaluate(()=>scoot.freeze=false);await p.waitForFunction(()=>!q.pending&&q.state.mode==='ride');
await p.evaluate(()=>scoot.freeze=true);
assert(await p.evaluate(()=>!q.cops.length&&!q.state.started&&q.log.trace.length===1&&JSON.parse(localStorage.bay7_records).escaped===1));
// End the donut on the original clear lane, as in escape-test. Traffic is
// frozen and can otherwise screen the bike from the patrol indefinitely.
await p.evaluate(()=>{window.startLane={...q.player}})
await p.keyboard.down('Shift');await p.keyboard.down('a');
await p.evaluate(()=>{for(let i=0;i<140&&q.state.level<2;i++)go(.1)})
assert.equal(await p.evaluate(()=>q.state.level),2)
await shot('backup')
await p.evaluate(()=>{for(let i=0;i<75&&q.state.level<3;i++)go(.1)})
await p.keyboard.up('a');await p.keyboard.up('Shift')
const full=await p.evaluate(()=>{
 q.place(startLane,false)
 for(let i=0;i<65&&q.cops.length<3;i++)go(.1)
 go(.3)
 return [q.state.level,q.cops.length,document.querySelectorAll('#tiers .live').length,q.cops.map(a=>Math.round(q.dist(a,q.player)))]
})
console.log('Full response',full)
assert.deepEqual(full.slice(0,3),[3,3,3])
await shot('fullResponse')
const waitDanger=async fraction=>p.evaluate(f=>{
 for(let i=0;i<750&&q.state.mode==='ride'&&q.state.bust<f;i++)go(.1)
 return q.state
},fraction)
const contact=await waitDanger(.1)
console.log('Contact',contact.mode,contact.arrestPhase,contact.elapsed)
assert.equal(contact.arrestPhase,'arrest')
assert.equal(await p.locator('#mirror').count(),0)
await shot('arrestWarning')
await press('Escape');await shot('arrestPause')
assert.equal(await p.evaluate(()=>q.state.bust),contact.bust)
await press('Escape')
const urgent=await waitDanger(.72)
assert.equal(urgent.arrestPhase,'urgent')
await shot('arrestUrgent')
console.log('Stopped',await p.evaluate(()=>{go(10);return check()}))
const caught=await p.evaluate(()=>q.state)
assert.equal(caught.mode,'caught')
assert(caught.elapsed-contact.elapsed>4.9)
await shot('capture')
await press('Escape')
await p.evaluate(()=>{for(let i=0;i<30;i++)q.frame(1/30,()=>{},true)})
assert(await p.evaluate(t=>q.state.mode==='caught'&&q.state.elapsed===t,caught.elapsed))
await p.evaluate(()=>{for(let i=0;i<40;i++)q.frame(1/30,()=>{},true)})
assert.equal(await p.evaluate(()=>q.state.mode),'over')
await shot('arrestLog');
await press('n');assert(await p.evaluate(()=>q.log.start!=='Embarcadero'&&!q.state.started));
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
