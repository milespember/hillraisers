const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:process.env.COMPACT?{width:1024,height:576}:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict');
await ready()
await click('startGame')
await p.waitForFunction(()=>q.state.mode==='tour',null,{timeout:20000})
const frames=[
 [.83,'introStrike'],[1.19,'introStamp'],[3,'introBay'],[6.52,'introRoute'],[7.21,'introBlend'],[7.85,'introDown'],
 [8.22,'introHoward'],[9.31,'introPack'],[10.92,'introWheel'],[11.78,'introChase'],[13.31,'introLastTrick'],
 [13.87,'introPolice'],[15.31,'introLights'],[16.98,'introChase3'],[18.18,'introTail'],
 [22.33,'introTrial'],[24.52,'introRace'],[25.12,'introGate'],[25.91,'introLaunch'],[26.37,'introLift'],
 [26.84,'introJump'],[27.32,'introDrop'],[27.87,'introLand'],[29.82,'introPull'],
 [31.55,'introCoast'],[32.23,'introDive'],[33.9,'introLead'],[35.59,'introFree'],[37.95,'introMap'],
 [41.45,'introExplore'],[44.35,'introReturn'],[44.9,'introOut']
]
const samples=[]
for(const [time,file] of frames){
 // Freeze the animation in the very frame being sampled. A second
 // Playwright round trip can otherwise run past the last camera cut.
 await p.waitForFunction(t=>{
  if(q.state.mode!=='tour')return true
  if(q.tourTime<t)return false
  scoot.freeze=true
  return true
 },time,{timeout:32000})
 const data=await p.evaluate(()=>{
  const f=q.film,a=q.player,c=q.ctx.camera
  const proj=new scoot.THREE.Vector3(a.x,a.y+1,a.z).project(c)
  return [q.state.mode,+q.tourTime.toFixed(2),f?.shot,Math.round(f?.distance),+f?.alpha?.toFixed(2),+a.lift.toFixed(2),+a.v.toFixed(1),+proj.x.toFixed(2),+proj.y.toFixed(2),q.squad.filter(a=>a.root.visible).length,+f?.wait?.toFixed(2),+q.ctx.hour.toFixed(2),document.getElementById('introTitle').textContent]
 })
 console.log(file,JSON.stringify(data))
 assert.equal(data[0],'tour')
 assert(await p.evaluate(()=>scoot.sound.cost().silent),'city ambience in '+file)
 if(file==='introBay')assert.match(await p.textContent('#titleCopy'),/1:1 scale replica/)
 if(data[2]===2)assert(Math.abs(data[11]-17.5)<.01,'Free Roam light changed')
 if(file==='introExplore'){
  assert.match(await p.textContent('#introLine'),/anywhere/i)
  assert.equal(await p.locator('#introWeather').count(),0)
 }
 if(file==='introRoute')assert.match(await p.textContent('#introLine'),/green line/i)
 if(file==='introStrike'||file==='introStamp'){
  const pose=await p.evaluate(()=>['markHill','markRaisers','markSF'].map(id=>+document.getElementById(id).style.opacity))
  if(await p.evaluate(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)){
   if(file==='introStrike')assert(pose[0]>pose[1]&&pose[1]>0&&pose[2]===0,pose.toString())
   if(file==='introStamp')assert(pose[0]===1&&pose[1]===1&&pose[2]>0&&pose[2]<1,pose.toString())
  }
 }
 if(file==='introBay'||file==='introReturn'){
  assert(await p.evaluate(()=>!document.getElementById('titleStage').hidden&&document.getElementById('filmTitle').hidden&&
   ['markHill','markRaisers','markBridge','markSF','titleCopy'].every(id=>+getComputedStyle(document.getElementById(id)).opacity===1)))
 }
 if(['introJump','introChase','introExplore'].includes(file)){
  assert.equal(data.at(-1),['Hooligan Mode','Time Trials','Free Roam'][data[2]])
  assert(await p.evaluate(()=>document.getElementById('titleStage').hidden&&
   ['filmTitle','introTitle','introLine'].every(id=>{
    const el=document.getElementById(id),b=el.getBoundingClientRect()
    return el.textContent&&+getComputedStyle(el).opacity===1&&b.width>0&&b.x>0&&b.bottom<document.getElementById('trackPlay').getBoundingClientRect().top
   })))
 }
 const info=await p.evaluate(()=>[demoScore.dataset.beat,demoValue.textContent,demoVoice.hidden?'':demoVoice.dataset.cue,q.film.demo.played.join(','),q.squad[2].body.rotation.x,q.squad[0].body.rotation.x])
 console.log('demo',info.join(' '))
 samples.push(data)
 await shot(file)
 const expected={introRoute:'challenge',introPack:'wager',introPolice:'lights',introChase3:'jail'}[file]
 if(expected){
  const [speaker,,,words]=require('./src/introLines.json')[expected]
  assert.equal(info[2],expected)
  assert.equal(await p.textContent('#demoName'),['Jax','Nova','Ace'][speaker])
  assert.equal(await p.evaluate(()=>demoWords.textContent),words)
  assert(await p.evaluate(()=>{
   const a=demoVoice.getBoundingClientRect(),b=demoScore.hidden?{left:innerWidth,right:innerWidth}:demoScore.getBoundingClientRect()
   return a.right<b.left&&a.x>0&&b.right<=innerWidth&&a.bottom<innerHeight*.42
  }))
 }
 if(file==='introPack'){
  assert.equal(await p.locator('#introTag').count(),0)
  assert(await p.evaluate(()=>q.nearest(q.player).s.n==='Howard Street'&&!q.player.deck&&q.squad.every(a=>!a.deck)))
  assert(await p.evaluate(()=>q.guide.mesh.visible&&q.guide.mesh.geometry.drawRange.count>0))
  assert(await p.evaluate(()=>q.squad[0].glance<-.4&&q.squad[2].glance>.4))
 }
 if(file==='introChase'){
  const separation=await p.evaluate(()=>{
   const project=a=>new scoot.THREE.Vector3(a.x,q.player.y+1,a.z).project(q.ctx.camera).x
   const rider=project(q.player)
   return Math.min(rider-project(q.squad[2]),project(q.squad[0])-rider)
  })
  console.log('Wheelie separation',separation)
  assert(separation>.15,'Rider obscures a wheelie')
  assert(await p.evaluate(()=>q.player.wheel>.5&&!q.squad[0].glance&&!q.squad[2].glance))
  assert.equal(info[2],'')
  assert(info[4]>.52&&info[5]>.48&&info[0]==='tandem'&&parseInt(info[1])>175)
  assert(await p.evaluate(()=>q.state.rep===0&&q.state.heat===0&&[...introLine.querySelectorAll('kbd')].map(k=>k.textContent).join(',')==='Space'))
  await key('Space')
  assert(await p.evaluate(()=>q.state.mode==='tour'))
 }
 if(file==='introLand')assert.equal(info[0],'land')
 if(file==='introPolice'){
  assert(await p.evaluate(()=>!q.guide.mesh.visible))
  const sweep=await p.evaluate(()=>{
   const f=q.film,s={near:9.06,out:18.68}
   let gap=Infinity,clearance=Infinity,maxStep=0,old
   for(let i=0;i<=7.7*120;i++){
    const local=4.42+i/120
    const rider=f.rider({shot:0,local,s})
    const pack=[rider,...q.squad.map(a=>f.crew(rider,a.id,local))]
    const cars=[f.patrol(0,local),f.patrol(1,local)]
    const axle=(c,d)=>({x:c.x+Math.sin(c.yaw)*d,z:c.z-Math.cos(c.yaw)*d})
    for(let k=0;k<2;k++){
     if(old)maxStep=Math.max(maxStep,q.dist(cars[k],old[k]))
     for(const d of [-1.55,0,1.55]){
      const point=axle(cars[k],d)
      for(const a of pack)clearance=Math.min(clearance,q.dist(point,a))
      for(const e of [-1.55,0,1.55])gap=Math.min(gap,q.dist(point,axle(cars[1-k],e)))
     }
    }
    old=cars
   }
   return {gap,clearance,maxStep}
  })
  console.log('Cornering and pursuit',sweep)
  assert(sweep.gap>2.2&&sweep.clearance>3&&sweep.maxStep<.24)
 }
 if(data[2]>0){assert.equal(info[2],'');assert.equal(info[3],'challenge,wager,lights,jail');assert(await p.evaluate(()=>!q.film.demo.speaking))}
 if(file==='introJump')assert(await p.evaluate(()=>q.player.air&&q.player.lift>2.5&&Math.abs(q.player.lean)>.11&&q.film.trialGate(q.player).course.name==='Sunset Air'))
 if(file==='introLand'){
  const landing=await p.evaluate(()=>q.player.touch)
  console.log('landing',landing)
  assert(landing.clean&&landing.distance>26)
 }
 if(file==='introGate'){
  const gap=await p.evaluate(()=>{
   const mark=q.marks.find(o=>o.mesh.visible&&o.mesh.name==='Street ramp'&&q.dist(q.player,o)<48)
   if(!mark)return Infinity
   const a=mark.mesh.geometry.attributes.position
   let max=0
   for(let i=0;i<a.count;i++)max=Math.max(max,Math.abs(a.getY(i)-mark.height[i]-q.ground(a.getX(i),a.getZ(i))))
   return max
  })
  assert(gap<.001,'intro jump surface drift '+gap)
 }
 if(data[2]===0&&data[3]<12){
  const chase=await p.evaluate(()=>q.ctx.patrolGroups.flat().map(r=>{
   const pos=r.root.position.clone();pos.y+=1.9;pos.project(q.ctx.camera)
   return [r.root.visible,pos.x,pos.y,pos.z,q.dist(r,q.player)]
  }))
  console.log('cars',JSON.stringify(chase))
  assert(await p.evaluate(()=>q.cops.length===0&&q.ctx.crewTraffic.length===4))
  const pursuit=await p.evaluate(()=>[q.ctx.patrolGroups.flat().map(a=>a.emergency),q.mix.sirenOut?.gain.value||0])
  if(data[1]<13.48){
   assert.deepEqual(pursuit[0],[],'No cruisers in the stunt shot')
   assert(pursuit[1]<.001,'No advance siren')
   assert(!['chase','escape'].includes(info[0]))
  }else{
   assert.deepEqual(pursuit[0],[true,true])
   assert(pursuit[1]>.1)
   assert(chase.every(([active,x,y,z,d])=>active&&Math.abs(x)<.95&&Math.abs(y)<.9&&Math.abs(z)<1&&d>8&&d<34))
   const heading=await p.evaluate(()=>q.ctx.patrolGroups[0].map(a=>Math.cos(a.yaw-q.player.yaw)))
   if(file==='introPolice')assert(heading.every(h=>h<.6),'Both cruisers should enter from the cross street')
   if(file==='introLights'||file==='introTail')assert(heading.every(h=>h>.94),'Both units must complete the turn')
  }
  assert.equal(data[9],4)
 }
 if(file==='introLead')assert(await p.evaluate(()=>q.mix.sirenOut.gain.value<.001&&q.ctx.patrolGroups[0]===q.cops&&!q.ctx.bridgeRace))
 if(file==='introBay'){
  await key('p'); assert(await p.evaluate(()=>document.getElementById('music').paused))
  await click('trackPlay')
  await p.waitForFunction(()=>!document.getElementById('music').paused)
 }
 await p.evaluate(()=>scoot.freeze=false)
}
await p.waitForFunction(()=>q.state.mode==='home')
const reset=async()=>assert(await p.evaluate(()=>demoVoice.hidden&&demoScore.hidden&&q.player.v===0&&q.player.wheel===0&&q.ctx.crewTraffic.length===0&&!q.ctx.introLane&&!q.squad.some(r=>r.root.visible)&&!q.ctx.bridgeRace&&q.ctx.patrolGroups[0]===q.cops&&!q.cops.length&&!q.tt&&q.dist(q.starts[0][1],q.player)<1&&q.ctx.camera.near===.08))
await reset()
assert(await p.evaluate(()=>document.querySelector('#menuTitle #gameMark')&&document.getElementById('studio').hidden))
await p.waitForTimeout(420)
await shot('afterOpening')
await click('opts');await click('replay')
await p.waitForFunction(()=>q.state.mode==='tour'&&q.tourTime>6.6&&q.film.demo.speaking)
assert(await p.evaluate(()=>demoVoice.dataset.cue==='challenge'&&!demoVoice.hidden&&demoName.textContent==='Jax'))
assert(await p.evaluate(()=>!q.ctx.patrolGroups.flat().length&&q.mix.sirenOut.gain.value<.001))
await key('Escape');await reset()
await click('opts');await click('replay')
await p.waitForFunction(()=>q.state.mode==='tour'&&q.tourTime>.5)
await key('w');await key('Enter');await ready()
assert(await p.evaluate(()=>q.state.mode==='ride'&&q.playMode==='free'&&!q.ctx.introLane&&!q.ctx.crewTraffic.length))
for(const a of samples.filter(s=>s[3]<12)){
 // The close angle centres the police, checked above. The wider
 // shot must keep the player in view along with both patrol vehicles.
 if(a[2]!==0||a[1]<13.48||a[1]>15.74)assert(Math.abs(a[7])<.45&&Math.abs(a[8])<.5)
 assert.equal(a[9],a[2]===0?4:0)
}
assert(samples.some(a=>a[2]===1&&a[5]>1.6))
assert(samples.filter(a=>a[4]===1).length>=3)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

