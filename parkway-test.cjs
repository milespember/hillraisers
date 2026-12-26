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
  const sites=await p.evaluate(()=>{
    const g=q.ctx.graph, x=-3252,z=-4024
    const lower=g.nearest(x,z,5,e=>e.name==='Lincoln Boulevard')
    const upper=g.around(x,z).map(k=>g.edges[k]).filter(e=>e.bridge&&e.name==='Presidio Parkway'&&g.on(e,x,z).dist<16)
    return [1,-1].map(sign=>({x:lower.x,z:lower.z,dx:lower.dx*sign,dz:lower.dz*sign,deck:false}))
      .concat(upper.map(e=>({...g.along(e,e.len/2),deck:true})))
  })
  assert.equal(sites.length,4)
  const tracks=await p.evaluate(()=>{
    const g=q.ctx.graph, {p,lean}=scoot.features.find(f=>f.name==='freeway').net
    return g.edges.filter(e=>e.underpass!==undefined).map(e=>{
      const {x,z,dx,dz}=g.along(e,0)
      let n=0,max=0
      for(let i=0;i<p.length;i+=4){
        const u=p[i]-x,v=p[i+2]-z,s=u*dx+v*dz
        if(s<0||s>e.len||Math.abs(v*dx-u*dz)>e.wr)continue
        max=Math.max(max,Math.abs(g.level(e,s)-p[i+1]),Math.abs(lean[i/4]))
        n++
      }
      return {n,max}
    })
  })
  console.log('Freeway lane samples',tracks)
  assert.equal(tracks.length,2)
  assert(tracks.every(t=>t.n>=4&&t.max<.01))
  for(const [i,site] of sites.entries()){
    const start=await p.evaluate(({x,z,dx,dz,deck})=>{
      const s=deck?25:34,side=deck?0:1.5
      const a={x:x-s*dx-side*dz,z:z-s*dz+side*dx,yaw:Math.atan2(dx,-dz)}
      q.place(a);scoot.freeze=false
      return a
    },site)
    await ride();await p.waitForTimeout(350)
    await p.screenshot({path:'parkway-'+i+'.jpg',quality:93})
    const result=await p.evaluate(({site,start})=>{
      const {x,z,dx,dz,deck}=site,w=q.ctx.world, moving=w.moving
      const guard=scoot.features.find(f=>f.name==='bridges').guard
      scoot.freeze=true
      try{
        w.moving=new Set([...moving].filter(a=>a.kind==='rail'))
        q.place(start,false)
        const a=q.player
        a.v=15
        let error=0,crash=0,delta=0,last=a.y,dist=-99,joins=0,prior=!!a.deck
        for(let j=0;j<190;j++){
          if(a.v>15)a.v=15
          q.keys.KeyW=true
          q.frame(1/30,()=>guard.step(),true)
          dist=(a.x-x)*dx+(a.z-z)*dz
          if(prior!==!!a.deck){joins++;prior=!!a.deck}
          if(deck?Math.abs(dist)<15:true)error=Math.max(error,Math.abs(a.y-(deck?w.ground(a.x,a.z,55).y:w.height(a.x,a.z))))
          delta=Math.max(delta,Math.abs(a.y-last));last=a.y
          crash=Math.max(crash,q.state.crashTimer)
          if(dist>(deck?24:31)||crash)break
        }
        return {dist,joins,error,crash,delta}
      }finally{q.keys.KeyW=false;w.moving=moving;scoot.freeze=false}
    },{site,start})
    console.log(i,site.deck?'upper':'lower',result)
    assert.equal(result.crash,0)
    assert(result.dist>(site.deck?24:31))
    assert.equal(result.joins,site.deck?2:0)
    assert(result.error<.32&&result.delta<.4)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
