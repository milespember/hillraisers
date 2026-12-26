import {walkways,postStations} from '../src/features/bridges/walkways'
import {KINDS} from '../src/features/cars/kinds'
import {ROAD,SERVICE} from '../src/core/tile'
import assert from 'node:assert/strict'

const {ceil,max,min,hypot,round}=Math
const clearance=max(4.2,ceil((max(...KINDS.map(k=>k.high))+.55)*10)/10)
const metres=x=>round(x*1000)/1000
// Use the same aligned decks and heights as the game, including freeways
// marked traffic-only. A road passing well above the walkway is not a
// floor below it. Do test ground lanes under that same upper road.
function streets(graph,tile){
 return (x,z,top)=>{
  const t=tile(x,z),cls=t?.surface(x,z)
  let highest
  for(const id of graph.around(x,z)){
   const e=graph.edges[id]
   if(e.tunnel)continue
   const s=graph.on(e,x,z)
   if(s.dist**2-s.side**2>.55**2 || s.side< -e.wl-.35 || s.side>e.wr+.35)continue
   let h
   if(e.bridge) {
    h=graph.level(e,s.s)
    // A crossing above the path also needs room for the motorway
    // girder (2.25 m with slab) and rider (1.95 m).
    if(h>=top+4.2)continue
   }else{
    if(cls!==ROAD&&cls!==SERVICE&&!t?.cut?.channel(x,z))continue
    h=max(t.height(x,z),t.pavement(x,z,cls))
   }
   assert(Number.isFinite(h))
   if(!highest||h>highest.h)highest={edge:id,street:e.name||e.cls,h}
  }
  return highest
 }
}
// Sample both triangles with their actual diagonal, including the two
// outside lips. A mid-span centreline check misses the approach slopes.
function inspect({S,w,th},road,spacing){
 const hits=new Map(),posts=[]
 let samples=0
 function triangle(a,b,c){
  const length=(a,b)=>hypot(a.x-b.x,a.z-b.z)
  const n=max(1,ceil(max(length(a,b),length(a,c),length(b,c))/spacing))
  for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
   const u=i/n,v=j/n
   const px=a.x+u*(b.x-a.x)+v*(c.x-a.x),pz=a.z+u*(b.z-a.z)+v*(c.z-a.z)
   const y=a.y+u*(b.y-a.y)+v*(c.y-a.y)
   const hit=road(px,pz,y)
   if(!hit)continue
   samples++
   const gap=y-th-hit.h
   if(gap<(hits.get(hit.edge)?.gap??Infinity))
    hits.set(hit.edge,{street:hit.street,edge:hit.edge,x:metres(px),z:metres(pz),gap})
  }
 }
 const side=(q,d)=>({x:q.x+q.rx*d,y:q.y,z:q.z+q.rz*d})
 for(let i=1;i<S.length;i++){
  const a=S[i-1],b=S[i],r=w+.1
  triangle(side(a,r),side(a,-r),side(b,-r))
  triangle(side(a,r),side(b,-r),side(b,r))
 }
 for(const s of postStations(S.at(-1).s)){
  const i=S.findIndex(p=>p.s>=s),a=S[i-1],b=S[i],f=(s-a.s)/(b.s-a.s)
  const at=k=>a[k]+f*(b[k]-a[k])
  if(at('y')-at('gl')<=2.6||at('gl')<=-2)continue
  const x=at('x'),z=at('z')
  // Check the whole 30 cm collision radius plus a small margin.
  for(let k=0;k<=12;k++){
   const radius=k ? .4 : 0
   const hit=road(x+radius*Math.cos(k*Math.PI/6),z+radius*Math.sin(k*Math.PI/6),at('y'))
   if(hit){posts.push({s,street:hit.street,x:metres(x),z:metres(z)});break}
  }
 }
 return {samples,hits:[...hits.values()],posts}
}
export function fitWalkways(graph,bridges,tile){
 const road=streets(graph,tile),walks=[...walkways(bridges.a)],omit=new Set()
 const fit={omit:[],posts:{}}
 const report={clearance,spans:walks.length,pavementSamples:0,low:[],linked:[],posts:[],kept:0,minimumKept:null}
 assert.equal(new Set(walks.map(w=>w.id)).size,walks.length,'Duplicate pedestrian span endpoints')
 for(const w of walks){
  const test=inspect(w,road,.3)
  report.pavementSamples+=test.samples
  const low=test.hits.filter(p=>p.gap<clearance)
  if(low.length){
   omit.add(w.id)
   report.low.push({span:w.k,hits:low.map(p=>({...p,gap:metres(p.gap)}))})
  }
 }
 // End-to-end sections of an elevated walk share a landing. Don't leave
 // suspended stairs or railings when cutting a low approach.
 const ends=w=>[w.S[0],w.S.at(-1)]
 for(const id of omit){
  const w=walks.find(w=>w.id===id)
  for(const q of walks){
   if(omit.has(q.id))continue
   if(ends(w).some(a=>a.y-a.gl>.6&&ends(q).some(b=>hypot(a.x-b.x,a.z-b.z,a.y-b.y)<.75))){
    omit.add(q.id);report.linked.push({span:q.k,joins:w.k})
   }
  }
 }
 fit.omit=[...omit]
 let minimum=Infinity
 for(const w of walks){
  if(omit.has(w.id))continue
  const test=inspect(w,road,.22)
  report.kept++
  for(const h of test.hits){
   assert(h.gap>=clearance,'Low retained span '+w.k+' '+JSON.stringify(h))
   minimum=min(minimum,h.gap)
  }
  if(test.posts.length){
   fit.posts[w.id]=test.posts.map(p=>p.s)
   for(const p of test.posts)report.posts.push({span:w.k,...p})
  }
 }
 report.minimumKept=Number.isFinite(minimum)?metres(minimum):null
 assert(walks.length&&report.kept&&report.pavementSamples,'Empty pedestrian span audit')
 return {report,fit}
}
