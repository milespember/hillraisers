// Exercise ordinary stunt inputs at loaded city starts, not a manually
// assigned wanted level. Check the cars and their HUD indicators together.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
 const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
 const shot=async name=>{await p.waitForTimeout(350);await p.screenshot({path:name+'.jpg',quality:91})}
 const ready=()=>p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:90000})
 await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'#inspect')
 await p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending,null,{timeout:60000})
 await p.click('#startGame');await p.keyboard.press('Escape')
 await p.click('#hooligan');await p.click('#crewHere');await ready()
 await p.evaluate(()=>{
  window.advance=(t,traffic=false)=>{
   for(let i=0;i<Math.round(t*30)&&q.state.mode==='ride';i++)
    q.frame(1/30,dt=>{if(traffic){q.ctx.time+=dt;for(const f of scoot.features)f.step?.(dt,q.ctx)}},true)
  }
  window.readPatrol=()=>({
   t:+q.state.elapsed.toFixed(2),heat:+q.state.heat.toFixed(1),level:q.state.level,
   eyes:q.state.engaged,search:q.state.searching,esc:q.state.escapes,
   marks:document.querySelectorAll('#tiers .live').length,phase:risk.dataset.phase,
   cars:q.cops.map(a=>[Math.round(q.dist(q.player,a)),a.seen,a.job,Math.round(a.v),a.root.visible])
  })
 })
 const missing=[]
 for(const i of [0,5,2,1,7,10,11,3,4,6,8,9,12,13]){
  await p.evaluate(i=>{
   scoot.freeze=false
   q.startRun()
   // Earn the call in a wide lane, then load each response site.
  },i)
  await ready()
  const call=await p.evaluate(i=>{
   scoot.freeze=true
   const lane=q.starts[i][1]
   q.keys.KeyA=q.keys.ShiftLeft=true
   for(let k=0;k<220&&!q.state.level;k++)advance(.1)
   delete q.keys.KeyA;delete q.keys.ShiftLeft
   if(!q.state.level)throw Error('Could not earn dispatch')
   q.place(lane);scoot.freeze=false
   return [q.starts[i][0],readPatrol()]
  },i)
  await ready();await p.evaluate(()=>{scoot.freeze=true;advance(.1)})
  if(!i){console.log('Call',call);await shot('respond')}
  const result=await p.evaluate(()=>{
   let first,contact,closest=1e4
   for(let i=0;i<150&&q.state.mode==='ride';i++){
    advance(.1,true)
    if(q.cops.length&&!first)first=readPatrol()
    if(q.state.engaged&&!contact)contact=readPatrol().t
    for(const a of q.cops)closest=Math.min(closest,q.dist(a,q.player))
    if(closest<23&&contact)break
   }
   return {first,contact,closest:Math.round(closest),end:readPatrol()}
  })
  console.log(call[0],JSON.stringify(result))
  if(!i)await shot('responded')
  const {first,contact,end}=result
  // The five HUD ticks show heat. Check visible patrol models separately.
  if(!first||!contact||end.esc||!first.cars[0][4]||first.t-call[1].t>6||end.marks!==end.level||!end.cars.every(c=>c[4]))missing.push(call[0])
 }
 console.log('Dispatch misses',missing,'errors',errors)
 assert.deepEqual(missing,[])
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
