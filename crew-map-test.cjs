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
await ready();await click('startGame');await key('Escape');
const settle=async()=>p.waitForFunction(()=>!q.atlas.moving)
const exit=async()=>{await key('Escape');await click('leave')}
const fits=async()=>p.evaluate(()=>{
 const boxes=[hooligan,spotName,rideHere,crewHere,flip,mapTools,mapRail,mapHelp,parRule,document.querySelector('#courses nav')].filter(n=>n.offsetWidth)
 return boxes.filter(el=>{
  const b=el.getBoundingClientRect()
  return b.x<0||b.right>innerWidth+1||b.bottom>innerHeight+1||(
    el===hooligan?Array.from(el.children).some(child=>{
     const box=child.getBoundingClientRect()
     return box.left<b.left||box.right>b.right||box.top<b.top||box.bottom>b.bottom
    }):el.scrollWidth>el.clientWidth+2)
 }).map(el=>el.id)
})
for(const [w,h] of [[1280,800],[1024,576]]){
 await p.setViewportSize({width:w,height:h})
 await click('start');await settle()
 assert(await p.isVisible('#rideHere')&&!await p.isVisible('#crewHere'))
 assert.equal(await p.locator('#startList button:visible').count(),18)
 await shot('freeStarts'+w);assert.deepEqual(await fits(),[])
 await p.click('#placeFilters [data-area="hills"]');await settle()
 assert.equal(await p.locator('#startList button:visible').count(),7)
 if(w===1280){
  await key('ArrowDown')
  assert.equal(await p.textContent('#spotName'),'Powell Street')
  await key('ArrowDown');await key('ArrowDown')
 }else{
  // The last committed start was Twin Peaks facing the opposite way.
  assert.equal(await p.textContent('#spotName'),'Twin Peaks')
  await key('ArrowDown');assert.equal(await p.textContent('#spotName'),'Mount Sutro')
  await key('ArrowUp')
 }
 await settle()
 assert.equal(await p.textContent('#spotName'),'Twin Peaks')
 const pin=p.locator('#mapStage #flip')
 const facing=await p.textContent('#spotDesc')
 const heading=await pin.evaluate(el=>el.style.getPropertyValue('--bearing'))
 await pin.click()
 assert.notEqual(await p.textContent('#spotDesc'),facing)
 assert.notEqual(await pin.evaluate(el=>el.style.getPropertyValue('--bearing')),heading)
 await pin.press('Space')
 assert.equal(await p.textContent('#spotDesc'),facing)
 await shot('freeHills'+w);assert.deepEqual(await fits(),[])
 assert(await p.evaluate(()=>q.atlas.view.zoom>1))
 await p.click('#placeFilters [data-area="all"]');await settle()
 assert.equal(await p.locator('#startList button:visible').count(),18)
 assert.equal(await p.textContent('#spotName'),'Twin Peaks')
 assert.deepEqual(await p.evaluate(()=>{const {x,z,zoom}=q.atlas.view;return [x,z,zoom]}),[630,260,1])
 await key('Escape')
 await p.hover('#hooligan')
 await shot('crewMenu'+w);assert.deepEqual(await fits(),[])
 await click('hooligan');await settle()
 await shot('crewOverview'+w)
 assert(await p.evaluate(()=>!pick.hidden&&crewHere.classList.contains('primary')&&rideHere.hidden&&spotName.textContent.length>0))
 await key('/');await p.keyboard.type('Twin Peaks');await key('Enter');await settle()
 await shot('crewPick'+w)
 assert.equal(await p.textContent('#spotName'),'Twin Peaks')
 assert.deepEqual(await fits(),[])
 const before=await p.textContent('#spotDesc');await click('flip')
 const after=await p.textContent('#spotDesc');assert.notEqual(after,before)
 assert(!await p.isVisible('#trialTab'))
 assert.equal(await p.textContent('#spotDesc'),after)
 if(w===1280){
  await key('Enter');await ready()
  const start=await p.evaluate(()=>{
   const a=q.starts.find(([name])=>name==='Twin Peaks')[1]
   return [q.playMode,q.dist(a,q.player),Math.cos(q.player.yaw-a.yaw),q.ctx.crewTraffic.length]
  })
  console.log('flipped',start)
  assert(start[0]==='hooligan'&&start[1]<18&&start[2]<-.98&&start[3]===4)
  await shot('crewTwin')
  await key('m');await p.click('#startList button:nth-child(17)')
  assert(await p.evaluate(()=>crewHere.hidden&&rideHere.textContent.includes('waypoint')))
  await key('Enter');await ready()
  assert(await p.evaluate(()=>q.pin?.name==='Mount Davidson'&&q.playMode==='hooligan'))
  await exit()
 }else{
  await p.click('#startList button:nth-child(16)');await key('Escape')
  await key('g');assert.equal(await p.textContent('#spotName'),'Twin Peaks')
  await key('Enter');await ready()
  assert(await p.evaluate(()=>q.playMode==='hooligan'&&q.dist(q.player,q.starts[14][1])<18))
  await exit()
 }
}
await key('m');await settle()
await p.click('#startList button:nth-child(18)');await settle()
await shot('crewFromMap')
assert(await p.evaluate(()=>!crewHere.hidden&&!rideHere.hidden&&rideHere.classList.contains('primary')))
await click('crewHere');await ready()
assert(await p.evaluate(()=>q.playMode==='hooligan'&&q.dist(q.player,q.starts[17][1])<18))
await exit()
await click('hooligan');await p.fill('#find','Powell & Market');await key('Enter');await settle()
await shot('crewCustom')
await key('g');await ready()
console.log('custom junction',await p.evaluate(()=>[q.playMode,q.log.start,q.player.x,q.player.z,q.ctx.crewTraffic.length]))
assert(await p.evaluate(()=>q.playMode==='hooligan'&&q.ctx.crewTraffic.length===4))
await exit()
await key('w');await p.fill('#find','Ocean Beach');await key('Enter');await settle()
assert.equal(await p.textContent('#spotName'),'Ocean Beach')
await key('Enter');await ready()
assert(await p.evaluate(()=>q.playMode==='free'&&q.dist(q.player,q.starts[6][1])<18))
await exit();await key('Enter');await settle()
assert.equal(await p.textContent('#spotName'),'Ocean Beach')
await p.dblclick('#startList button:first-child');await ready()
assert(await p.evaluate(()=>q.state.mode==='ride'&&q.playMode==='free'&&q.dist(q.player,q.starts[0][1])<18))
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
