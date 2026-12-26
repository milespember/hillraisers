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


await key("3")
await p.evaluate(()=>q.place({...q.meet,yaw:q.player.yaw}))
await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 window.run=sec=>{for(let i=0;i<Math.round(sec*30);i++)q.frame(1/30,()=>{},true)}
})
await p.keyboard.down('ArrowUp');await p.evaluate(()=>run(.12));await p.keyboard.up('ArrowUp')
const ring=await p.evaluate(()=>{run(2);return [q.meet.name,q.meet.inside&&!q.meet.arrived&&!q.G.meetCount,q.ctx.takeover?.posts.filter(Boolean).length,q.squad.map(a=>a.v.toFixed(2))]})
console.log('sideshow',ring)
assert(ring[1]&&ring[2]>=2)
await shot('crew-circle')
await p.keyboard.down('Shift');await p.keyboard.down('ArrowLeft');await p.keyboard.down('ArrowUp')
await p.evaluate(()=>run(2.85))
console.log('score',await p.evaluate(()=>[q.life.memory.shows,q.state.meetCount,q.state.rep,q.player.donut]))
assert(await p.evaluate(()=>q.life.memory.shows===1&&q.state.meetCount===1))
await p.keyboard.up('Shift');await p.keyboard.up('ArrowLeft');await p.keyboard.up('ArrowUp')
await key('4')
console.log("route",await p.evaluate(()=>[q.life.ride.order,q.squad.find(a=>a.peel)?.peel?.name]))
await p.evaluate(()=>run(7.4))
assert(await p.evaluate(()=>q.life.ride.split===null&&!q.squad.some(a=>a.peel)))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
