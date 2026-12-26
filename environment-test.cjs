// Launch the game via the same buttons and keyboard paths as a player.
// Set GAME_URL to exercise a separate preview server.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  const key=k=>p.keyboard.press(k),click=id=>p.click('#'+id)
  const ride=()=>p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:45000})
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'#inspect',{waitUntil:'domcontentloaded'})
  await click('startGame')
  await key('g');await p.click('#crewHere') // queue a shortcut during the studio logo
  await ride()
  const starts=await p.evaluate(()=>q.starts.map(s=>s[0]))
  let vertices=0,zones=0,jumps=0
  const problems=[]
  for(let i=0;i<starts.length;i++){
   if(i){await key('g');await key('ArrowDown');await key('Enter');await ride()}
   const result=await p.evaluate(i=>{
    const {ctx:{world:w},player:p,squad}=q
    const problems=[]
    if(q.playMode!=='hooligan'||!document.getElementById('loading').hidden)problems.push('ride hidden')
    if(q.dist(p,q.starts[i][1])>25)problems.push('wrong location')
    if(q.ctx.crewTraffic.length!==4)problems.push('missing crew traffic')
    const actors=[p,...squad]
    let maxGap=0
    for(const [k,a] of actors.entries()){
     if(k&&!a.root.visible)problems.push([k,'hidden'])
     const {x,z}=a,y=k?a.root.position.y:a.y,g=w.ground(x,z,y)
     maxGap=Math.max(maxGap,Math.abs(y-g.y))
     if(!Number.isFinite(y)||Math.abs(y-g.y)>.15)problems.push([k,'wrong height',y,g.y])
     const hit=w.collide(x,z,.4,y).hit
     if(hit)problems.push([k,'overlap',hit.kind])
     for(let n=0;n<k;n++)if(q.dist(actors[n],a)<1.6)problems.push([k,'touching',n])
    }
    return {maxGap,problems}
   },i)
   console.log(starts[i],result)
   if(result.problems.length)problems.push([starts[i],result.problems])
   if(process.env.SHOTS)await p.screenshot({path:'start-'+i+'.jpg',quality:90})
   await key('Escape');await click('leave')
   assert(await p.evaluate(()=>q.state.mode==='home'&&!q.tt&&!q.squad.some(a=>a.root.visible)&&!q.ctx.crewTraffic.length))
  }
  await key('w');await p.click('#rideHere');await ride()
  const spots=await p.evaluate(()=>[q.starts[0][1],...q.library.filter(c=>!c.span).flatMap(c=>c.jumps.map(j=>c.dunes?j:j.s.ramp)),q.starts[6][1]].map(({x,z,yaw})=>({x,z,yaw:yaw||0})))
  for(const spot of spots){
   await p.evaluate(s=>q.place(s),spot);await ride()
   const found=await p.evaluate(()=>{
    const hit=[]
    for(const m of q.marks){
     if(q.dist(q.player,m)>67)continue
     if(!m.mesh.visible)throw Error(m.mesh.name+' not visible')
     const attr=m.mesh.geometry.attributes.position
     let gap=0
     for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),z=attr.getZ(i),y=attr.getY(i)-m.height[i]
      gap=Math.max(gap,Math.abs(y-q.paintHeight({x,z,deck:m.deck})))
      if(m.mesh.name==='Street ramp')gap=Math.max(gap,Math.abs(y-q.ground(x,z)))
     }
     hit.push([m.mesh.name,gap,attr.count])
    }
    return hit
   })
   assert(found.length,'No visible course markings at '+JSON.stringify(spot))
   for(const [name,gap,n] of found){
    assert(gap<.001,name+' drift '+gap)
    vertices+=n
    if(name==='Street ramp')jumps++;else zones++
   }
  }
  console.log({vertices,zones,jumps,problems,errors})
  assert(jumps>=7&&zones>0)
  assert.deepEqual(problems,[])
  assert.deepEqual(errors,[])
  assert.equal(await p.evaluate(()=>scoot.error),0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
