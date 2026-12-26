// Run with --write after city:fit. Work on the same 4 m lattice as the
// terrain worker, including the duplicate margins at streamed tile edges.
import {createServer} from 'vite'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const server=await createServer({configFile:false,appType:'custom',
 server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true},
 plugins:[{name:'offline',transform(source,id){
  if(id.endsWith('/freewayGrade.ts'))return 'export const gradeTile=()=>{}, gradeDelta=()=>0'
  if(id.endsWith('.ts'))return source.replace('document.baseURI','self.location.href')
 }}]})
try{
 globalThis.self={location:new URL('http://local/')}
 globalThis.fetch=async path=>new Response(readFileSync('public'+new URL(path,self.location).pathname))
 const {Graph}=await server.ssrLoadModule('/src/core/graph.ts')
 const {TileData}=await server.ssrLoadModule('/src/core/tile.ts')
 const {unpack}=await server.ssrLoadModule('/src/core/unpack.ts')
 const g=await Graph.load('http://local/world/graph.bin'),tiles=new Map()
 const city=JSON.parse(readFileSync('tools/city-fit.json'))
 for(const file of readdirSync('public/world/tiles').filter(name=>name.endsWith('.bin'))){
  const [i,j]=file.split('.')[0].split('_').map(Number)
  const data=await unpack('/world/tiles/'+file)
  Object.assign(data.a,city[i+'_'+j])
  tiles.set(i+j*1024,new TileData(i,j,data))
 }
 const {floor,abs,min,max,round}=Math
 const tile=(x,z)=>tiles.get(floor(x/256)+floor(z/256)*1024)
 const height=(x,z)=>tile(x,z)?.height(x,z)??NaN
 // Keep the sharp side of a cut out of the smoothing kernel. It separates
 // two routes at different levels, not adjacent points on one lane.
 const original=new Map()
 for(const t of tiles.values()){original.set(t,t.channels);t.channels=[]}
 const roads=g.edges.filter(e=>e.cls.startsWith('motorway')&&!e.tunnel&&!e.bridge)
 const nodes=new Map(),key=(x,z)=>x+32768*z
 // A node is shared across lanes, directions and tiles. Protect the
 // approaches to bridge decks and keep headroom in existing underpasses.
 function node(i,j){
  const id=key(i,j)
  if(nodes.has(id))return nodes.get(id)
  const x=i*4,z=j*4,t=tile(x,z),y=height(x,z)
  let lo=-2.8,hi=2.8
  if(!t||y<1)lo=hi=0
  else{
   if(t.surface(x,z)!==0){lo=-.45;hi=.45}
   for(const k of g.around(x,z)){
    const e=g.edges[k]
    if(!e.bridge)continue
    const q=g.on(e,x,z)
    if(q.dist>max(e.wl,e.wr)+4)continue
    const gap=g.level(e,q.s)-y
    if(abs(gap)<1.8){lo=max(lo,-.18);hi=min(hi,.18);continue}
    if(gap>0)hi=min(hi,max(0,gap-6))
   }
  }
  const n={lo,hi,d:0}
  nodes.set(id,n)
  return n
 }
 // Set the last few metres of pavement to the elevation of the
 // adjoining deck. Never continue the terrain solver under a bridge.
 function approach(e,s,end,y){
  const p=g.along(e,s)
  if(abs(height(p.x,p.z)-y)>1.8)return
  for(let i=round(p.x/4)-4;i<=round(p.x/4)+4;i++)for(let j=round(p.z/4)-4;j<=round(p.z/4)+4;j++){
   const x=i*4,z=j*4,d=((x-p.x)*p.dx+(z-p.z)*p.dz)*(end?-1:1)
   const v=(z-p.z)*p.dx-(x-p.x)*p.dz
   const sidewalk=tile(x,z)?.surface(x,z)===1,margin=sidewalk?1.5:1
   if(d< -3||d>5||v>e.wr+margin||v< -e.wl-margin)continue
   const delta=y-height(x,z)
   if(!Number.isFinite(delta)||abs(delta)>(sidewalk?5:3.6))continue
   const n=node(i,j)
   n.lo=n.hi=n.d=delta*min(1,(7-d)/5)
  }
 }
 for(const e of roads)for(const end of [0,1]){
  if(e.span){
   const {deck,from,to}=e.span
   if(end)approach(e,from,1,deck.ya)
   else approach(e,to,0,deck.yb)
  }
  const id=end?e.b:e.a
  const deck=g.out[id].map(i=>g.edges[i]).find(b=>b.bridge&&b.cls===e.cls)
  if(!deck)continue
  approach(e,end?e.len:0,end,deck.a===id?deck.ya:deck.yb)
 }
 const curves=[],banks=[]
 function constraint(list,limit,...samples){
  const weights=new Map()
  let base=0
  for(const [x,z,v] of samples){
   base+=v*height(x,z)
   const i=floor(x/4),j=floor(z/4),a=x/4-i,b=z/4-j
   for(let u=0;u<=1;u++)for(let w=0;w<=1;w++){
    const n=node(i+u,j+w)
    if(n.lo===n.hi){base+=n.d*v*(u?a:1-a)*(w?b:1-b);continue}
    weights.set(n,(weights.get(n)||0)+v*(u?a:1-a)*(w?b:1-b))
   }
  }
  if(!Number.isFinite(base))return
  const terms=[...weights],norm=terms.reduce((sum,[,v])=>sum+v*v,.08)
  list.push({base,limit,terms,norm})
 }
 for(const e of roads)for(let s=5;s<e.len-5;s+=1){
  if(e.span&&s>e.span.from-4&&s<e.span.to+4)continue
  const {x,z,dx,dz}=g.along(e,s)
  const w=.66*min(e.wl,e.wr)
  // Limit the grade change over the wheel paths, not the slope itself.
  for(const u of [-w,0,w]){
   const a=x-u*dz,b=z+u*dx
   constraint(curves,.10,[a,b,-2],[a-4*dx,b-4*dz,1],[a+4*dx,b+4*dz,1])
   if(u&&s%2)constraint(banks,.048*w,[a,b,1],[x,z,-1])
  }
 }
 function relax(list,gain){
  for(const {base,limit,terms,norm} of list){
   let v=base
   for(const [n,w] of terms)v+=w*n.d
   if(abs(v)<=limit)continue
   const step=gain*(v-Math.sign(v)*limit)/norm
   for(const [n,w] of terms)n.d=min(n.hi,max(n.lo,n.d-w*step))
  }
 }
 for(let i=0;i<20;i++){
  if(i<10)relax(banks,.16)
  relax(curves,.66)
 }
 const patch=new Map()
 for(const [id,n] of nodes)if(abs(n.d)>.025)patch.set(id,round(n.d*100))
 const out={}
 function measure(){
  let samples=0,sharp=0,banked=0
  for(const e of roads)for(let s=5;s<e.len-5;s+=2){
   if(e.span&&s>=e.span.from&&s<=e.span.to)continue
   const {x,z,dx,dz}=g.along(e,s)
   const w=.66*min(e.wl,e.wr)
   if(abs(height(x-w*dz,z+w*dx)-height(x+w*dz,z-w*dx))>.16*w)banked++
   for(const u of [-w,0,w]){
    const X=x-u*dz,Z=z+u*dx
    const b=height(X+4*dx,Z+4*dz)+height(X-4*dx,Z-4*dz)-2*height(X,Z)
    if(!Number.isFinite(b))continue
    samples++
    if(abs(b)>.32)sharp++
   }
  }
  return {samples,sharp,banked}
 }
 for(const [t,channels] of original)t.channels=channels
 const before=measure()
 for(const t of tiles.values()){
  const a=[]
  for(let i=0;i<t.h.length;i++){
   const cm=patch.get(key(t.i*64+i%67-1,t.j*64+floor(i/67)-1))
   if(cm){a.push(i,cm);t.h[i]+=cm/100}
  }
  if(a.length)out[t.i+t.j*1024]=a
 }
 const after=measure()
 console.log({roads:roads.length,points:patch.size,before,after})
 assert(after.sharp<before.sharp&&after.banked<before.banked)
 const file='src/core/freewayGrade.json'
 if(process.argv.includes('--write'))writeFileSync(file,JSON.stringify(out)+'\n')
 else assert.deepEqual(JSON.parse(readFileSync(file)),out)
}finally{await server.close()}
