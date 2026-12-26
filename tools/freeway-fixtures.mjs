// Check the final mast buffers independently of the placement filter.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createServer} from 'vite'
const server=await createServer({configFile:false,appType:'custom',
 server:{middlewareMode:true,ws:false,watch:null},optimizeDeps:{noDiscovery:true},
 plugins:[{name:'offline',transform(source,id){
  if(id.endsWith('.ts'))return source.replace('document.baseURI','self.location.href')
 }}]})
try {
 globalThis.self={location:new URL('http://local/')}
 globalThis.fetch=async path=>new Response(readFileSync('public'+new URL(path,self.location).pathname))
 const {Graph}=await server.ssrLoadModule('/src/core/graph.ts')
 const {freeway,masts,MAST}=await server.ssrLoadModule('/src/core/freeway.ts')
 const {misplaced}=await server.ssrLoadModule('/src/core/fixtures.ts')
 const g=await Graph.load('http://local/world/graph.bin')
 const {a}=await freeway(g),posts=await masts(g),lights=await masts(g,true)
 const total=a.lk.filter(k=>!(k&1)).length
 assert(posts.length/5>total*.8)
 assert.equal(lights.length-posts.length,5*(a.lk.length-total))
 let closest=Infinity
 for(let k=0;k<posts.length;k+=5){
  const [x,y,z]=posts.subarray(k,k+3)
  assert(Number.isFinite(x+y+z))
  for(const id of g.around(x,z)){
   let e=g.edges[id]
   if(e.tunnel||!e.cls.startsWith('motorway'))continue
   if(e.span){
    const s=g.on(e,x,z).s
    if(s>=e.span.from&&s<=e.span.to)e=e.span.deck
   }
   const p=g.on(e,x,z)
   if(e.bridge){
    const gap=g.level(e,p.s)-y
    if(gap>MAST+1.1||gap< -1.2)continue
   }else{
    const support=g.deck(x,z,y)
    if(support&&Math.abs(support.y-y)<1.3)continue
   }
   const clearance=p.dist-(p.side>0?e.wr:e.wl)
   assert(clearance>.155,'Mast overlaps freeway '+id+' at '+x+','+z)
   closest=Math.min(closest,clearance)
  }
 }
 // A full-height lamp would penetrate the span. Low fixtures under the
 // same deck are fine, and a lamp on the shoulder should remain.
 const deck=g.edges[5699],p=g.along(deck,400),y=g.level(deck,400)
 // Isolate the upper deck from the separate road directly underneath.
 const isolated=Object.create(g)
 isolated.around=()=>[deck.id]
 assert(misplaced(isolated,p.x,p.z,y-6,2))
 assert(misplaced(isolated,p.x,p.z,y-6,1,true))
 assert(!misplaced(isolated,p.x,p.z,y-6,3))
 assert(!misplaced(isolated,p.x-p.dz*(deck.wr+1),p.z+p.dx*(deck.wr+1),y,2))
 console.log({total,retained:posts.length/5,closest})
}finally{await server.close()}
