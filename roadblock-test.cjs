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
await ready();await click('startGame');await key('Escape');await click('start');await key('Enter');await ready()
await p.evaluate(()=>{
 window.goTo=(id,d)=>{
  const a=q.gates.find(o=>o.id===id);
  window.active=a;
  let s=q.mainRoads.filter(s=>s.e.id===id).sort((s,t)=>Math.abs(s.start+s.l/2-(a.at-d*a.dir))-Math.abs(t.start+t.l/2-(a.at-d*a.dir)))[0];
  if(!s)throw Error('Disconnected '+id)
  const pos=q.ctx.graph.along(a.e,a.at-d*a.dir)
  q.place({x:pos.x,z:pos.z,yaw:a.yaw,deck:a.bridge?s:null})
 }
 window.run=(n)=>{for(let j=0;j<n;j++)q.frame(1/30,()=>{},true)}
 window.read=()=>[active.id,q.dist(q.player,active).toFixed(1),q.player.v.toFixed(2),active.root?.visible,document.getElementById('alarm').innerText,q.state.crashTimer]
})
for(const [id,d,name] of [[10339,92,'baystop'],[10284,20,'westend'],[18342,26,'marinstop'],[7700,14,'marinreturn'],[4581,20,'serrastop'],[19016,24,'bayshorestop'],[14222,17,'parkstop'],[4837,10,'bayridge'],[19429,6,'crestwood']]){
 await p.evaluate(([id,d])=>{scoot.freeze=false;goTo(id,d)},[id,d]);await ready()
 await p.evaluate(()=>{scoot.freeze=true;run(2)})
 console.log(name,await p.evaluate(read=>window.read()))
 if(id===10339){
  await p.waitForTimeout(1100)
  await key('m');await shot('blocksmap');await key('Escape')
  await p.keyboard.down('w')
  console.log(await p.evaluate(()=>{q.player.v=32;run(90);return read()}));await shot('approach')
  console.log(await p.evaluate(()=>{run(144);return read()}))
  await p.keyboard.up('w');await shot(name);
  assert(await p.evaluate(()=>q.dist(q.player,active)>3.8&&q.dist(q.player,active)<6&&q.player.v===0&&q.state.crashTimer===0));await key('c');await p.evaluate(()=>run(2));await shot('bars')
  await p.evaluate(()=>q.ctx.emit('daytime',22));await p.waitForTimeout(1800);await p.evaluate(()=>run(2));await shot('nightstop')
  await key('u');await p.keyboard.down('w');console.log('return',await p.evaluate(()=>{run(72);return read()}));await p.keyboard.up('w');assert(await p.evaluate(()=>q.dist(q.player,active)>20&&q.player.v>10));await key('c');await key('c');await p.evaluate(()=>q.ctx.emit('daytime',13))
 }else await shot(name)
}
const failures=await p.evaluate(()=>{
 const failures=[]
 for(const a of q.gates){
   q.blocks.frame(a,0)
   if(!a.root||!q.mainRoads.some(s=>s.e.id===a.id))failures.push([a.id,'render'])
   for(const side of [-.97,0,.97]){
    const x=a.x-a.fz*side*a.width,z=a.z+a.fx*side*a.width
    const p={x:x-a.fx*1.7,z:z-a.fz*1.7}
    if(!q.blocks.test(p,x-a.fx*1.49,z-a.fz*1.49,1.66)||q.blocks.test(p,x-a.fx*2,z-a.fz*2,1.66))failures.push([a.id,'collision',side])
   }
 }
 for(const id of [17252,15716,22260,22261]){
  const s=q.mainRoads.find(s=>s.e.id===id)
  if(!s||q.blocks.approach(q.on(s,.5*s.l)))failures.push([id,'crossing'])
 }
 return failures
})
assert.deepEqual(failures,[])
await p.evaluate(()=>{
 for(const id of [17252,15716]){
  const s=q.mainRoads.filter(s=>s.e.id===id).at(-1)
  const p=q.on(s,s.l-1)
  q.place(p,false);q.player.v=12;q.passage()
  if(q.dist(q.player,p)<30)throw Error('Closed tunnel '+id)
 }
})
console.log('gates',await p.evaluate(()=>q.gates.map(a=>[a.id,q.mainRoads.some(s=>s.e.id===a.id),a.root?.position.y.toFixed(1)])))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
