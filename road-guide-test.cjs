const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.GAME_URL||'http://127.0.0.1:8642/'
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await b.newPage({viewport:{width:1360,height:840}}),errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack.slice(0,270))})
  p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,320));console.log(errors.at(-1))}})
  const key=k=>p.keyboard.press(k),click=id=>p.click('#'+id)
  const ready=()=>p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:60000})
  const shot=async name=>{await p.waitForTimeout(470);await p.screenshot({path:name+'.jpg',quality:92})}
  await p.goto(url+'#inspect')
  await click('startGame');await key('g');await p.click('#crewHere');await ready()
  await p.evaluate(()=>{
   window.inspect=()=>{
    const m=q.guide.mesh,g=m.geometry,a=g.attributes.position,c=g.attributes.color,count=g.drawRange.count
    let points=0,forward=0,min=999,max=-999,bad=0,bridge=0
    for(const i of new Set(g.index.array.slice(0,count))){
     if(c.getW(i)<.08)continue
     const x=a.getX(i),y=a.getY(i),z=a.getZ(i),p=q.player
     points++
     if((x-p.x)*Math.sin(p.yaw)-(z-p.z)*Math.cos(p.yaw)>2)forward++
     const d=q.ctx.world.slot(x,z)?.data
     const surface=q.ctx.world.ground(x,z,y)
     if(surface.deck)bridge++
     if(!d&&!surface.deck)continue
     const diff=y-(surface.deck?surface.y:d.pavement(x,z)+q.ctx.rampRise(x,z))
     if(Math.abs(diff-.038)>.05)bad++
     min=Math.min(min,diff);max=Math.max(max,diff)
    }
    return {name:q.pin?.name||q.meet.name,mesh:m.visible,hex:m.material.color.getHexString(),nodes:q.path.length,points,forward,bridge,bad,min,max}
   }
   window.go=n=>{for(let i=0;i<n;i++)q.frame(1/30,()=>{},true)}
  })
  const opening=await p.evaluate(()=>inspect())
  console.log('Start',opening)
  assert(opening.mesh&&opening.forward>100)
  await shot('start')
  await key('h');await p.waitForTimeout(250);assert(await p.evaluate(()=>!q.guide.mesh.visible))
  await key('h')
  const starts=await p.evaluate(()=>{
   let ahead=0
   for(let i=0;i<20;i++){
    q.pickMeet(false)
    q.draw()
    if(inspect().forward>100)ahead++
   }
   return ahead
  })
  console.log('Embarcadero starts with a visible line ahead',starts,'/ 20')
  assert(starts>=18)
  const errorsByStart=[]
  for(const index of [5,9,14,0,1,2,3,4,6,7,8,10,11,12,13,15,16,17]){
   await p.evaluate(i=>q.place(q.starts[i][1]),index)
   await ready()
   const gate=await p.evaluate(()=>{
    q.pickMeet(false,1)
    q.draw()
    return [!!q.meet.gate,q.meet.incoming.l,inspect().forward,q.dist(q.path.at(-1),q.meet)]
   })
   assert(gate[0]&&gate[1]>=90&&gate[2]>5&&gate[3]<.05,'Checkpoint at start '+index+' '+JSON.stringify(gate))
   await p.evaluate(()=>q.pickMeet(false,0))
   await p.waitForTimeout(300)
   const spot=await p.evaluate(()=>inspect())
   console.log(index,JSON.stringify(spot))
   if(!spot.mesh||spot.forward<=5||spot.hex!=='dafe2e')errorsByStart.push(index)
   if(index===2||index===5)assert(spot.bridge>180)
   assert(spot.bad<=Math.max(4,spot.points*.02))
   await shot('spot'+index)
  }
  await p.evaluate(()=>q.place(q.starts[0][1]));await ready();await key('e')
  await key('m');await p.fill('#find','California & Powell');await key('Enter');await click('rideHere');await ready()
  await shot('pin')
  const pin=await p.evaluate(()=>inspect())
  console.log('Pinned',pin)
  assert(pin.mesh&&pin.forward>100&&pin.hex==='ff992e'&&pin.bad===0)
  const turn=await p.evaluate(()=>{
   const path=q.path
   for(let i=1;i<path.length-1;i++){
    const a=path[i-1],b=path[i],c=path[i+1]
    if(!a.links||q.dist(a,b)<26||q.dist(c,b)<10||q.dist(b,q.pin)<40)continue
    const s=a.links.find(r=>r.a===b||r.b===b)
    if(!s||s.bridge||Math.abs(((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(q.dist(a,b)*q.dist(b,c)))>.57)continue
    const sign=s.b===b?1:-1,position=q.on(s,sign===1?s.l-21:21,sign*1.38)
    if(sign===-1)position.yaw+=Math.PI
    window.corner={a,b,c,position}
    q.place(position)
    return s.n
   }
  })
  if(turn){
   await ready();await shot('corner')
   console.log('Corner',turn,await p.evaluate(()=>inspect()))
   const traversal=await p.evaluate(()=>{
    const {a,b,c,position}=corner
    const sample=(from,to,u)=>({
     x:from.x+(to.x-from.x)*u,z:from.z+(to.z-from.z)*u,
     yaw:Math.atan2(to.x-from.x,from.z-to.z),deck:null
    })
    let previous=-1,checks=0
    for(const [from,to,lo,hi] of [[a,b,1-20/q.dist(a,b),1],[b,c,0,Math.min(.95,23/q.dist(b,c))]]){
     for(let i=0;i<=22;i++){
      const p=sample(from,to,lo+(hi-lo)*i/22)
      const fix=q.guide.track(p)
      if(!fix||q.guide.progress<previous)throw Error('Lost corner '+i)
      previous=q.guide.progress
      q.guide.draw(p,true)
      if(!q.guide.mesh.visible)throw Error('Line disappeared at '+i)
      checks++
     }
    }
    q.place(position,false);q.navigate();q.draw()
    return [checks,previous]
   })
   console.log('Projected corner samples',traversal)
   assert(traversal[0]===46&&traversal[1]>28)
   await p.keyboard.down('w');await p.waitForTimeout(1000);await p.keyboard.up('w')
   await shot('moving')
   const missed=await p.evaluate(()=>{
    const {a,b}=corner,p=q.player
    // Ride back down the approach, outside the original match window.
    const u=Math.min(q.dist(a,b)-2,39)/q.dist(a,b)
    const pos={x:b.x+(a.x-b.x)*u,z:b.z+(a.z-b.z)*u,yaw:Math.atan2(a.x-b.x,b.z-a.z),deck:null}
    const before=q.path
    q.place(pos,false)
    scoot.freeze=true
    go(32)
    const result=[q.path!==before,!!q.pin,q.guide.mesh.visible]
    scoot.freeze=false
    return result
   })
   console.log('Reacquired after missed turn',missed)
   assert.deepEqual(missed,[true,true,true])
   await p.evaluate(()=>q.place(q.starts[0][1]));await ready()
  }
  await key('m');await click('clear');await key('Escape');await ready()
  await shot('unpinned')
  assert(await p.evaluate(()=>!q.pin&&q.guide.mesh.material.color.getHexString()==='dafe2e'))
  const chase=await p.evaluate(()=>{
   scoot.freeze=true;q.keys.ShiftLeft=q.keys.KeyA=true
   for(let i=0;i<600&&!q.wanted.active;i++)go(1)
   go(4);return [q.wanted.active,q.guide.mesh.visible,!!q.ctx.takeover,q.meet.progress]
  })
  console.log('Dispatch',chase)
  assert.deepEqual(chase,[true,true,false,0]);await shot('chaseGuide')
  await key('Escape');await p.evaluate(()=>scoot.freeze=false);await click('leave');await key('w');await p.click('#rideHere');await ready()
  assert(await p.evaluate(()=>!q.guide.mesh.visible))
  await key('m');await p.fill('#find','California & Powell');await key('Enter');await click('rideHere');await ready()
  await p.waitForFunction(()=>q.guide.mesh.visible)
  assert.equal((await p.evaluate(()=>inspect())).hex,'ff992e')
  await key('m');await click('clear');await key('Escape');await ready()
  assert(await p.evaluate(()=>!q.pin&&!q.guide.mesh.visible))
  assert.deepEqual(errors,[]);assert.deepEqual(errorsByStart,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
