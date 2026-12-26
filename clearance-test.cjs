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
  await click('startGame');await key('w');await p.click('#rideHere');await ride()
  const baseline=process.env.BASELINE==='1'
  if(!baseline){
   const {readFileSync}=require('node:fs'),{join}=require('node:path')
   const {walkways}=await import('./src/features/bridges/walkways.ts')
   const {unpack}=await import('./src/core/unpack.ts')
   const fit=require('./tools/footbridge-fit.json'),audit=require('./city-audit.json').footbridges
   const load=global.fetch
   global.fetch=async file=>new Response(readFileSync(file))
   const {a}=await unpack(join(__dirname,'public/bridges/bridges.bin'))
   global.fetch=load
   // The worker transmits each surviving floor as seven floats. Inspect
   // the actual collision tables, including retained and removed spans.
   const floors=[]
   let kept=0
   for(const {id,S,w} of walkways(a)){
    if(fit.omit.includes(id))continue
    kept++
    for(let i=1;i<S.length;i++){
     const u=S[i-1],v=S[i]
     floors.push(u.x,u.z,v.x,v.z,u.y,v.y,w)
    }
   }
   assert.equal(kept,audit.kept)
   const live=await p.evaluate(({floors,posts})=>{
    const {F,P}=scoot.features.find(f=>f.name==='bridges').guard
    const problem=[]
    for(const q of posts)for(let i=0;i<P.length;i+=5)
     if(Math.hypot(P[i]-q.x,P[i+1]-q.z)<.28)problem.push(q)
    return {floors:F.length,mismatch:F.findIndex((v,i)=>v!==Math.fround(floors[i])),posts:problem}
   },{floors,posts:audit.posts})
   assert.deepEqual(live,{floors:floors.length,mismatch:-1,posts:[]})
   console.log(kept,'walkways,',floors.length/7,'floor segments verified')
  }
  const sites=[
   ['Jackson Street',3503,-3015,'jackson'],['Davis Street',3437,-3138,'davis'],
   ['Drumm Street',3600,-2778,'drumm'],['Davis Street',3498,-2755,'plaza'],
   ['The Embarcadero',2385,-4250,'wharf'],['Clay Street',3437,-2805,'clay'],
   ['Front Street',3393,-2746,'front'],['Davis Court',3462,-2976,'court'],
   ['Howard Street',3191,-1588,'howard']
  ]
  for(const [street,x,z,name] of sites){
   const spot=await p.evaluate(({street,x,z})=>{
    // Street names and world positions survive re-numbering of the graph.
    const s=q.ctx.graph.nearest(x,z,8,e=>e.name===street&&!e.bridge&&!e.tunnel)
    if(!s)return null
    const {dx,dz}=s,yaw=Math.atan2(dx,-dz)
    // Stream the next street before handing control back to real time.
    q.place({x:x-dx*17,z:z-dz*17,yaw})
    scoot.freeze=false
    return {dx,dz,x:s.x,z:s.z,yaw}
   },{street,x,z})
   assert(spot,'Missing site '+name)
   await ride();await p.waitForTimeout(310)
   await p.screenshot({path:'clearance-'+name+'.jpg',quality:93})
   if(baseline)continue
   const result=await p.evaluate(({dx,dz,x,z,yaw})=>{
    const w=q.ctx.world,guard=scoot.features.find(f=>f.name==='bridges').guard
    // Look for ghost surfaces along the approach, centre and both wheel
    // paths. A full-height query also catches a surviving floating deck.
    const issues=[]
    for(let d=-4;d<=4;d+=.25)for(const side of [-.8,0,.8]){
     const X=x+d*dx-side*dz,Z=z+d*dz+side*dx,Y=w.height(X,Z)
     const h=guard.floor(X,Z,Y+3.95,.14)
     if(h!==null&&h>Y-.2)issues.push([X,Z,h,Y])
    }
    // Drive the bike through the crossing on the fixed-step simulator.
    // Isolate the street from random passing traffic. Preserve all
    // guard bodies, fixed objects, parked vehicles and floor callbacks.
    const moving=w.moving
    scoot.freeze=true
    try{
     w.moving=new Set([...moving].filter(a=>a.kind==='rail'))
     q.place({x:x-6*dx,z:z-6*dz,yaw},false)
     q.keys.KeyW=true
     q.player.v=10
     let lift=0,crash=0
     for(let i=0;i<49;i++){
      q.player.v=Math.min(10,q.player.v)
      q.frame(1/30,()=>guard.step(),true)
      crash=Math.max(crash,q.state.crashTimer)
      if((q.player.x-x)*dx+(q.player.z-z)*dz>5)break
      lift=Math.max(lift,Math.abs(q.player.y-w.height(q.player.x,q.player.z)))
     }
     const a=q.player
     return {issues,distance:(a.x-x)*dx+(a.z-z)*dz,lift,crash}
    }finally{
     // Keep the simulation frozen between sites. Resuming at 10 m/s into
     // live traffic here could carry a crash timer into the next check.
     delete q.keys.KeyW
     q.player.v=0
     w.moving=moving
    }
   },spot)
   console.log(name,result)
   assert.deepEqual(result.issues,[],name)
   if(!(result.distance>3&&result.lift<.28&&!result.crash))errors.push(name+' failed ride-through')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
