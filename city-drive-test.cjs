// Run against a served build. Locations are world metres. The same camera
// and the same 4-contact test can be used for a baseline and a candidate.
const assert=require('node:assert/strict')
const { chromium }=require('playwright')
const shapes=require(require('fs').existsSync(__dirname+'/sizes.json')?'./sizes.json':'./src/features/cars/sizes.json')
const url=process.env.GAME_URL||'http://127.0.0.1:8642/'
const places=[['Noriega',-3050,1578],['Fourteenth',-2947,2232],['Conzelman',-4043,-6621],['Bristol',6440,-4635],['Hillside',-1707,2335],['NobHill',1],['Market',13],['Marina',5]]
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
 try{
  const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
  await p.goto(url+'#inspect')
  await p.click('#startGame');await p.keyboard.press('w');await p.click('#rideHere')
  const ready=()=>p.waitForFunction(()=>window.q&&scoot.ready&&!q.pending&&q.state.mode==='ride',null,{timeout:60000})
  await ready()
  await p.evaluate(kinds=>{
   const stats=window.stats={samples:0,sink:0,gap:0,severe:0,worst:0,perSite:{},worstGap:0,examples:[]}
   window.measure=()=>{
    const {world,traffic}=q.ctx
    for(const c of traffic.cars){
     if(q.dist(q.player,c)>105||c.flex||!c.q)continue
     const k=kinds[c.k],g=world.ground(c.x,c.z,c.y)
     if(!k||g.deck||!c.here||!world.settled(c.x,c.z,5,false))continue
     const [u,v,w,s]=c.q
     const lx=1-2*(v*v+w*w),ly=2*(u*v+s*w),lz=2*(u*w-s*v)
     const fx=2*(u*w+s*v),fy=2*(v*w-s*u),fz=1-2*(u*u+v*v)
     let hi=-Infinity,low=-Infinity,j=0
     for(const f of [k.front,k.rear])for(const l of [k.track,-k.track]){
      const X=c.x+fx*f+lx*l,Z=c.z+fz*f+lz*l
      const t=world.slot(X,Z)?.data
      const d=t?.pavement(X,Z)+q.ctx.rampRise(X,Z)-(c.y+fy*f+ly*l+(c.travel?.[j++]??0))
      hi=Math.max(hi,d);low=Math.max(low,-d)
     }
     if(!Number.isFinite(hi+low))continue
     const a=stats.perSite[window.spot]??=[0,0,0]
     stats.samples++;a[0]++
     if(hi>.04){stats.sink++;a[1]++}
     if(low>.08){stats.gap++;a[2]++}
     if(hi>.15)stats.severe++
     if(hi>.04||low>.08){
      const r=n=>+n.toFixed(3)
      if(stats.examples.length<10)stats.examples.push({site:window.spot,kind:c.kind,x:r(c.x),z:r(c.z),y:r(c.y),sink:r(hi),gap:r(low),spring:Array.from(c.travel||[],r)})
     }
     stats.worstGap=Math.max(stats.worstGap,low)
     if(hi>stats.worst){stats.worst=hi;stats.where=[c.kind,c.x,c.z,c.y]}
    }
   }
  },shapes)
  for(const [name,x,z] of places){
   console.log(name,await p.evaluate(([name,x,z])=>{
    window.spot=name
    if(z===undefined){q.place(q.starts[x][1]);return q.starts[x][0]}
    const {s}=q.nearest({x,z,deck:null})
    const d=(x-s.x)*s.dx+(z-s.z)*s.dz
    const a=q.on(s,Math.max(3,Math.min(s.l-3,d-12)),.65)
    q.place(a)
    return [s.n,a.x,a.z]
   },[name,x,z]))
   await ready()
   await p.waitForTimeout(570)
   for(let k=0;k<8;k++){await p.evaluate(()=>window.measure());await p.waitForTimeout(90)}
   await p.screenshot({path:name+'.jpg',quality:93})
  }
  const s=await p.evaluate(()=>window.stats)
  console.log('CONTACT',JSON.stringify(s),'ERRORS',errors.slice(0,4))
  assert(s.samples>200,'No moving traffic to inspect')
  assert.deepEqual(errors,[])
  if(!process.env.BASELINE){
   assert(s.sink/s.samples<.035,'Excessive tyre penetration')
   assert(s.severe/s.samples<.005,'Severe floating or sinking vehicles')
   assert(s.gap/s.samples<.035,'Suspended tyres')
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
