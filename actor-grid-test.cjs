// Run against a production build with GAME_URL and CHROME_PATH. Compare
// every probe in a pursuit to the full collision scan on the same tick.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')

async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=metal','--ignore-gpu-blocklist']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'#inspect',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000})
  await p.click('#startGame')
  await p.keyboard.press('Escape')
  await p.click('#hooligan')
  await p.click('#crewHere')
  await p.waitForFunction(()=>q.state.mode==='ride'&&!q.pending&&q.ctx.world.moving.size>=16,null,{timeout:60000})
  const result=await p.evaluate(()=>{
   scoot.freeze=true
   const {ctx,G}=q,w=ctx.world,grid=w.actorGrid
   const original=w.collide,mayHit=grid.mayHit
   let full=false,queries=0,rejected=0,contacts=0
   grid.mayHit=function(x,z,r){
    if(full)return true
    const possible=mayHit.call(this,x,z,r)
    if(!possible)rejected++
    return possible
   }
   w.collide=function(...args){
    const a=original.apply(this,args)
    full=true
    const b=original.apply(this,args)
    full=false
    queries++
    if(b.hit)contacts++
    // Static wall hits may be freshly allocated, moving bodies must be identical.
    if(a.x!==b.x||a.z!==b.z||a.nx!==b.nx||a.nz!==b.nz||
       a.hit?.kind!==b.hit?.kind||a.hit?.ref!==b.hit?.ref||
       (w.moving.has(b.hit)&&a.hit!==b.hit))throw Error('Changed contact at '+args.join(','))
    return a
   }
   try{
    G.started=true
    G.collisionTime=100
    q.wanted.heat=90
    for(let i=0;i<480;i++){
     G.clock+=1/120
     G.elapsed+=1/120
     q.stepActors(1/120)
     ctx.time+=1/120
     for(const f of scoot.features)f.step?.(1/120,ctx)
    }
    return {queries,rejected,contacts,patrols:q.cops.length}
   }finally{
    delete w.collide
    delete grid.mayHit
   }
  })
  console.log(result)
  assert(result.queries>1000&&result.rejected>100&&result.contacts>0)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
