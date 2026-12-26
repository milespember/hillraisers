const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await browser.newPage({viewport:{width:1200,height:760}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
  const key=k=>p.keyboard.press(k),click=id=>p.click('#'+id)
  const ride=()=>p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:50000})
  await p.goto('http://127.0.0.1:8642/#inspect',{waitUntil:'domcontentloaded'})
  await click('startGame');await key('w');await p.click('#rideHere');await ride()
  await p.waitForTimeout(400)
  assert(await p.evaluate(()=>!q.keys.KeyW&&q.state.mode==='ride'&&!q.state.started&&!q.player.v),'throttle stuck after tap')
  await key('Escape');await click('reset');await ride()
  assert(await p.evaluate(()=>document.getElementById('loading').hidden))
  // Make the next ride wait on a slow street. A cancel must never let an
  // old landing callback start a ride after returning to the menu.
  await key('Escape');await click('leave')
  await p.evaluate(()=>{
   const w=q.ctx.world,settled=w.settled.bind(w)
   window.hold=true
   w.settled=(x,z,r,...opts)=>r===92&&window.hold?false:settled(x,z,r,...opts)
  })
  await key('g');await key('ArrowDown');await key('Enter');await p.waitForFunction(()=>q.pending)
  await key('m')
  assert(await p.evaluate(()=>q.state.mode==='ride'&&q.pending))
  await key('Escape')
  assert(await p.evaluate(()=>q.state.mode==='home'&&!q.pending&&document.getElementById('loading').hidden))
  await key('w');await p.click('#rideHere')
  await p.waitForFunction(()=>document.getElementById('loading').textContent.includes('ESC'),null,{timeout:15000})
  await p.evaluate(()=>window.hold=false)
  await ride()
  console.log('Quick launch, reset, cancelled load and delayed ride passed')
  for(const id of [17252,15716]){
   assert(await p.evaluate(id=>{
    const s=q.mainRoads.filter(s=>s.e.id===id).at(-1)
    const p=q.on(s,s.l-1)
    q.place(p,false);q.player.v=12;q.passage()
    window.dispatchEvent(new Event('blur'))
    return q.dist(q.player,p)>30&&q.state.mode==='pausepanel'
   },id))
   await p.waitForFunction(()=>document.getElementById('loading').hidden)
   assert(await p.evaluate(()=>q.state.mode==='pausepanel'&&!q.ctx.hurry))
   await click('resume');await ride()
   console.log('Tunnel exit stayed paused after focus loss',id)
  }
  assert.deepEqual(errors,[])
  assert.equal(await p.evaluate(()=>scoot.error),0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
