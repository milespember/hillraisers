// Inspect the actual ground triangles before the renderer releases the CPU buffers.
const assert=require('node:assert/strict')
const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
 try {
 const p=await b.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,170))})
 await p.goto((process.env.GAME_URL||'http://127.0.0.1:8642/')+'#inspect')
 await p.click('#startGame');await p.keyboard.press('g');await p.click('#crewHere')
 const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready&&q.state.mode==='ride',null,{timeout:60000})
 await ready()
 await p.evaluate(()=>{
  const f=scoot.features.find(f=>f.name==='furniture')
  const S=window.S={tiles:0,roots:0,high:0,low:0,missing:0,onDeck:0,max:0,examples:[],signs:0,orphans:0,detached:[],cars:{},crew:{}}
  q.ctx.on('tile',t=>{
   if(t.lod||!f||!f.parts)return
   const g=t.built.ground?.ground,P=g?.attrs.position.array,I=g?.index
   const X=t.data.x0,Z=t.data.z0,part=[...f.parts].find(a=>a.x===X&&a.z===Z&&!a.tall)
   if(!part||!P||!I)return
   S.tiles++
   const cells=new Map()
   for(let j=0;j<I.length;j+=3){
    const a=I[j]*3,b=I[j+1]*3,c=I[j+2]*3
    const k=Math.floor((P[a]+P[b]+P[c])/12)+64*Math.floor((P[a+2]+P[b+2]+P[c+2])/12)
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(a,b,c)
   }
   const poles=[],boards=[]
   for(const [n,list] of part.lists.entries()){
    if(!list)continue
    const model=f.names[n]
    for(let j=0;j<list.length;j+=16){
     const x=list[j]-X,z=list[j+2]-Z,y=list[j+1]
     if(model==='blade')boards.push([x,z,y,list[j+9]])
     if(['signalHead','pedHead','signalArm','blade','wide','plate','lampArm','transformer','shelterGlass'].includes(model))continue
     if(['signalPole','signalTall','stop','steelPole','woodPole','namePost','gold','cobra','twin','pagoda','parkLamp'].includes(model))poles.push([x,z,y,model])
     // Packed positions include the outermost edge (256 m). Test both
     // sides of an exact cell line, clamped to this tile's 64 cells.
     const candidates=a=>[...new Set([-.0001,.0001].map(e=>Math.max(0,Math.min(63,Math.floor((a+e)/4)))))]
     const v=[]
     for(const u of candidates(x))for(const w of candidates(z))v.push(...(cells.get(u+64*w)||[]))
     // Use barycentric interpolation on each triangle under the prop.
     let top=-Infinity
     for(let k=0;k<v.length;k+=3){
      const a=v[k],b=v[k+1],c=v[k+2]
      const ex=P[b]-P[a],ez=P[b+2]-P[a+2],fx=P[c]-P[a],fz=P[c+2]-P[a+2],dx=x-P[a],dz=z-P[a+2]
      const D=ex*fz-fx*ez
      if(Math.abs(D)<.000001)continue
      const u=(dx*fz-dz*fx)/D,w=(ex*dz-ez*dx)/D
      if(Math.min(u,w,1-u-w)<-.0001)continue
      top=Math.max(top,(1-u-w)*P[a+1]+u*P[b+1]+w*P[c+1])
     }
     if(!Number.isFinite(top)){
      const deck=q.ctx.graph.deck(x+X,z+Z,1e3)
      if(deck&&Math.abs(deck.y-y)<.05){S.onDeck++;continue}
      S.missing++
      if(S.examples.length<10)S.examples.push([model,x+X,z+Z,'unsupported'])
      continue
     }
     S.roots++
     S.max=Math.max(S.max,y-top)
     if(y-top>.025){S.high++;if(S.examples.length<10)S.examples.push([model,x+X,z+Z,y-top])}
     if(y-top<-.08)S.low++
    }
   }
   for(const [x,z,y,size] of boards){
    S.signs++
    const d=Math.min(...poles.map(([a,b])=>Math.hypot(a-x,b-z)))
    // A post can belong to a neighbouring tile when the sign lies on a seam.
    if(Math.min(x,z,256-x,256-z)>2&&d>(size>1.1?1.78:.16)){S.orphans++;if(S.detached.length<4)S.detached.push([x+X,z+Z,y,d,size])}
   }
  })
  window.check=setInterval(()=>{
   if(q.pending||q.state.mode!=='ride')return
   const w=q.ctx.world,p=q.player
   for(const a of q.squad)if(a.root.visible){
    const r=a.type==='atv'?.58:.31
    for(const d of [-.64,0,.64]){
     const x=a.x+d*Math.sin(a.yaw),z=a.z-d*Math.cos(a.yaw),hit=w.collide(x,z,r,a.root.position.y).hit
     if(hit){const k=[window.now,hit.kind,a.id,d].join('/');S.crew[k]=(S.crew[k]||0)+1}
    }
   }
   for(const c of q.ctx.traffic.cars){
    if(q.dist(c,p)>110||!w.slot(c.x,c.z)?.data)continue
    const g=w.ground(c.x,c.z,c.y)
    if(Math.abs(c.y-g.y)>.65)S.cars[window.now+'-'+c.kind+'-'+c.id]=[c.x,c.z,c.y,g.y,w.height(c.x,c.z),g.deck].map(v=>typeof v==='number'?+v.toFixed(2):v)
   }
  },75)
 })
 for(const i of [7,13,9,6,3,5,10,1,4,8,12,11,2,0]){
  await p.evaluate(i=>{window.now=i;q.place(q.starts[i][1])},i)
  await ready()
  await p.keyboard.down('w');await p.waitForTimeout(i===7||i===13?1900:780);await p.keyboard.up('w')
  if(process.env.SHOTS&&(i===7||i===13))await p.screenshot({path:'run'+i+'.jpg',quality:94})
  console.log(i,await p.evaluate(()=>[S.tiles,S.high,S.roots,S.signs,S.orphans,q.player.v]))
  await p.keyboard.press('Escape');await p.click('#reset');await ready()
 }
 const stats=await p.evaluate(()=>{clearInterval(window.check);return S})
 console.log(stats)
 assert(stats.roots>1000&&stats.signs>100,'insufficient detailed tiles')
 assert.equal(stats.high,0,'object base more than 25 mm above the mesh')
 assert.equal(stats.missing,0,'fixtures without a supporting surface')
 assert.equal(stats.low,0,'fixtures buried more than 8 cm')
 assert.equal(stats.orphans,0,'unsupported street sign')
 assert.equal(await p.evaluate(()=>scoot.error),0)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
