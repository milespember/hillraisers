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
await ready();await click('startGame');
await p.waitForFunction(()=>q.state.mode==='tour',{},{timeout:18000})
await p.waitForFunction(()=>q.tourTime>=9.37,null,{timeout:90000})
await shot('rollin')
await p.waitForFunction(()=>q.tourTime>=11.32)
await shot('riders')
assert(await p.evaluate(()=>!q.mix.sirenOut?.gain.value))
await p.waitForFunction(()=>q.tourTime>=13.9)
assert(await p.evaluate(()=>q.mix.sirenOut.gain.value>.1&&q.ctx.patrolGroups.flat().length===2))
await key('Escape')
await p.waitForFunction(()=>q.state.mode==='home')
await p.waitForFunction(()=>q.mix.sirenOut.gain.value<.001)
assert(await p.evaluate(()=>q.ctx.patrolGroups[0]===q.cops&&!q.cops.length&&!q.ctx.bridgeRace&&!q.ctx.crewTraffic.length))
await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=(sec)=>{for(let i=0;i<Math.round(sec*30);i++){if(window.balance&&i%6===0)q.keys.Space=q.player.wheel<.61;q.frame(1/30,()=>{},true)}return [q.player.v.toFixed(1),q.squad.map(a=>[q.dist(q.player,a).toFixed(2),a.body.rotation.x.toFixed(2),a.v.toFixed(1)])]}
})
await p.keyboard.down('w');await p.evaluate(()=>window.balance=true)
for(const [sec,name] of [[1.6,'wheely'],[2,'wheels'],[1.6,'pack']]){
 console.log(name,await p.evaluate(sec=>run(sec),sec));await shot(name)
}
await p.evaluate(()=>{window.balance=false;delete q.keys.Space})
if(!await p.evaluate(()=>document.body.classList.contains('riding')))await key('c');await p.evaluate(()=>run(.1));await shot('helmcrew')
await p.keyboard.down('b')
const check=await p.evaluate(()=>{run(.02);const dir=q.ctx.camera.getWorldDirection(new scoot.THREE.Vector3());return dir.x*Math.sin(q.player.yaw)-dir.z*Math.cos(q.player.yaw)})
assert(check<-.94);await shot('helmrear')
await p.keyboard.up('b');await p.evaluate(()=>run(.02))
assert(await p.evaluate(()=>document.body.classList.contains('riding')&&!document.body.classList.contains('lookBack')))
await p.keyboard.up('w')
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
