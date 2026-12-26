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
await ready();await click('startGame');await key('Escape');await key('w');await key('Enter');await ready();
const helmet=()=>p.evaluate(()=>document.body.classList.contains('riding'))
assert(await helmet())
assert(!await p.isVisible('#speed'))
const drag=async()=>{
 const angle=()=>p.evaluate(()=>q.ctx.camera.rotation.y)
 const before=await angle()
 await p.mouse.move(650,330);await p.mouse.down();await p.mouse.move(802,367,{steps:5})
 await p.waitForTimeout(100)
 const result=Math.abs(await angle()-before)
 await p.mouse.up()
 return result
}
assert((await drag())<.001)
await key('c')
assert(!await helmet()&&await p.isVisible('#speed'))
assert((await drag())>.25)
await key('c');assert(!await helmet())
await key('c');assert(await helmet())
await key('Escape');await click('rideSettings')
assert.equal(await p.evaluate(()=>+document.querySelector('#cameraMode [aria-checked=true]').dataset.index),1)
await p.click('#cameraMode [data-index="0"]');await click('done');await click('reset');await ready()
assert(!await helmet())
await key('Escape');await click('rideSettings')
await p.click('#cameraMode [data-index="1"]');await click('done');await click('reset');await ready()
assert(await helmet())
console.log('Starting camera, locked helmet, external drag, dashboard and saved choices passed.')
const result=await p.evaluate(()=>{
 scoot.freeze=true
 const w=q.ctx.world,moving=w.moving,p=q.player,k=q.keys
 w.moving=new Set()
 const trees=[]
 for(const s of w.slots.values())if(s.near)for(const o of s.near.round){
  if(o.kind!=='tree')continue
  if(q.dist(p,o)<180&&Math.abs(o.y-w.height(o.x,o.z))<1)trees.push(o)
 }
 const all=trees.length
 const radius=Math.min(...trees.map(t=>t.r))
 let hit=false
 for(const a of trees){
  if(a.r>.27||!w.nearbyTrunks(a.x,a.z,[]).includes(a))continue
  const x=a.x,z=a.z+2.8,y=q.ground(x,z)
  if(w.collide(x,z,.8,y).hit||w.collide(x,z-.8,.6,y).hit)continue
  if(w.collide(a.x,a.z,.12,a.y).hit?.kind!=='tree')continue
  q.place({x,z,yaw:0},false)
  // Move just outside the wheel probes, inside the leaning hand guard.
  const offset=.96+a.r
  p.x=x-offset;p.z=a.z+.66;p.lean=-.55;p.v=18
  // At this height only the hand guard reaches the tree. Skip a
  // candidate if the tyres would have encountered another obstacle.
  if([.75,.25,-.25,-.75].some(d=>w.collide(p.x,p.z-.15-d,.345,p.y).hit))continue
  const ok=q.cityMove(p,p.x,p.z-.15,18,1/120)
  hit=!ok
  if(hit)break
 }
 w.moving=moving
 return {all,radius,hit}
})
console.log('Rendered tree contacts',result)
assert(result.all>0&&result.hit)
assert(!errors.length)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
