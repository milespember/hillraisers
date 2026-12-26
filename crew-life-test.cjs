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
await p.waitForFunction(()=>q.radio.played>=1,null,{timeout:10000})
await shot('crew-opening')
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=(sec)=>{for(let i=0;i<Math.round(sec*30);i++){if(window.balance&&i%4===0){
    const b=q.player.balance,v=b?b.side+.16*b.rate:0
    q.keys.KeyD=v<-.17;q.keys.KeyA=v>.17
   }
   if(window.balance&&i%6===0)q.keys.Space=q.player.wheel<.61;q.frame(1/30,()=>{},true)}return [q.player.v.toFixed(1),q.squad.map(a=>[a.state,q.dist(q.player,a).toFixed(1),a.body.rotation.x.toFixed(2),a.v.toFixed(1)]),q.life.ride.order,q.radio.last?.text]}
})
const run=s=>p.evaluate(sec=>run(sec),s)
await key('q');console.log(await run(.1));await shot('crew-calls')
assert.deepEqual(await p.locator('#calls button').evaluateAll(rows=>rows.map(b=>b.value)),['1','3','4'])
await key('2')
assert(await p.evaluate(()=>q.radio.menu))
await p.click('#calls button[value="1"]')
assert(await p.evaluate(()=>q.life.ride.order==='pack'))
await key('Escape');await p.evaluate(()=>scoot.freeze=false);await click('reset');await ready();await p.evaluate(()=>scoot.freeze=true)
assert(await p.evaluate(()=>q.radio.last.name==='startKeys'&&q.life.ride.order==='flow'))
await run(.1);await key('4');await p.keyboard.down('w');console.log('split',await run(.3));assert(await p.evaluate(()=>q.squad.some(a=>a.peel)))
console.log('scout',await run(3))
await p.keyboard.up('w')
await key('1');console.log('pack',await run(1));await key('3');console.log('show',await run(.5));await shot('crew-show')
assert(await p.evaluate(()=>q.life.ride.order==='show'&&q.meet.kind===0&&q.race.stage===1&&!q.squad.some(a=>a.peel)))
await key('Escape');await click('rideSettings')
await p.evaluate(()=>{const v=document.querySelector('#crewVolume');v.value=0;v.oninput()})
await click('done');await click('resume')
const plays=await p.evaluate(()=>q.radio.played)
await key('1');await run(.5);await p.waitForTimeout(250)
assert.equal(plays,await p.evaluate(()=>q.radio.played))
await p.evaluate(()=>scoot.freeze=false);await p.reload();await ready()
assert(await p.evaluate(()=>document.querySelector('#crewVolume').value==='0'))
console.log('Confirmed playback, regroup, sideshow and saved mute',plays)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
