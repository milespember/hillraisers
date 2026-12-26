const {chromium}=require('playwright')
;(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']})
try{
 const errors=[]
 const p=await b.newPage({viewport:{width:1360,height:850}})
 p.on('pageerror',e=>errors.push(e.message))
 const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:50000})
 await p.goto('http://127.0.0.1:8642/#inspect');await ready();await p.click('#startGame');await p.keyboard.press('Escape')
 for(const i of [6,7,8,1,2,3,4,5]){
  await p.keyboard.press('t');await p.click('[data-group="'+(i<5?0:1)+'"]');await p.click('[data-course="'+i+'"]')
  await p.click('#rideHere');await ready()
  const clusters=await p.evaluate(()=>{
   const c=q.tt.course,clusters=[]
   for(const [index,g] of c.gates.entries()){
    let group=clusters.find(a=>q.dist(c.gates[a[0]],g)<150)
    if(!group)clusters.push(group=[])
    group.push(index)
   }
   return clusters
  })
  let problems=[],sampled=0,shotted=false
  for(const cluster of clusters){
   const shot=await p.evaluate(({cluster,shotted})=>{
    const t=q.tt,c=t.course,shot=!shotted&&cluster.find(n=>c.gates[n].skill?.kind==='line')
    t.index=typeof shot==='number'?shot:cluster[0];t.count=90
    q.place(c.at(c.gates[t.index].d-21))
    return typeof shot==='number'
   },{cluster,shotted})
   await ready()
   await p.waitForFunction(cluster=>cluster.every(n=>{const g=q.tt.course.gates[n];return q.ctx.world.settled(g.x,g.z,12,false)}),cluster,{timeout:7000}).catch(()=>{})
   const issues=await p.evaluate(cluster=>{
    const c=q.tt.course,w=q.ctx.world,issues=[],m=w.moving;w.moving=new Set()
    for(const n of cluster){
     const g=c.gates[n],side=g.skill?.side||0
     if(!w.settled(g.x,g.z,12,false)){issues.push([n,'missing']);continue}
     const w0=g.skill?.kind==='line'?g.skill.width:0
     for(const d of [-10,-7,-4,-2,0,2,5,7])for(const shift of w0?[-w0,0,w0]:[0]){
      const a=c.at(g.d+d,side+shift)
      const hit=w.collide(a.x,a.z,.385,a.y).hit
      if(hit)issues.push([n,Math.round(g.d),g.s.n,g.skill?.kind,side,d,shift,hit.kind])
     }
    }
    w.moving=m;return issues
   },cluster)
   sampled+=cluster.length;problems.push(...issues)
   if(shot){
    await p.evaluate(()=>{scoot.freeze=true;q.tt.count=.001;for(let j=0;j<40;j++)q.frame(1/30,()=>{},true)})
    await p.waitForTimeout(300)
    await p.screenshot({path:'city'+i+'.jpg',quality:94});shotted=true
    await p.evaluate(()=>scoot.freeze=false)
   }
  }
  console.log(i,sampled,JSON.stringify(problems))
  if(problems.length)process.exitCode=1
 }
 if(errors.length)throw Error(errors[0])
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
