// Ground corrections are recomputed from the pristine public data. Coordinates
// and distances in this file are metres. Only the output is rounded to cm.
import {fitParkway,parkwayRise} from '../src/core/lincoln'
import {fitWalkways} from './footbridge-scan.js'
import {fitHills} from './hillside-scan.js'
import {fitUnderpasses} from './underpasses.js'
import {TileData,ROAD} from '../src/core/tile'
import {buildings} from '../src/core/shapes'
import {build as parked} from '../src/features/cars/build'
import {build as ground} from '../src/features/ground/build'
import {tyrePlane} from '../src/features/cars/contact'
import {KINDS} from '../src/features/cars/kinds'
import {readFileSync,readdirSync,writeFileSync,renameSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {min,max,abs,hypot,floor,ceil,round}=Math
const clamp=(v,lim)=>max(-lim,min(lim,v))
const tiles=new Map(),key=(i,j)=>i+j*32768,entry=(x,z)=>tiles.get(key(floor(x/256),floor(z/256)))
const at=(x,z)=>entry(x,z)?.data
const metre=x=>round(x*1000)/1000
const hash=createHash('sha256')
const worst=()=>[]
function note(list,v,props){
 if(!Number.isFinite(v)||v<=0||list.length===10&&list.at(-1).value>=v)return
 list.push({value:metre(v),...props})
 list.sort((a,b)=>b.value-a.value);if(list.length>10)list.pop()
}
function probe(x,z) {
 const t=at(x,z)
 if(!t||t.surface(x,z)!==ROAD)return
 return t.pavement(x,z,ROAD)
}
// Each section compares opposite wheel paths perpendicular to the street,
// never the change in altitude along the hill. Leave conflict areas alone.
function sections(graph,bridges,offsetAlong=0){
 const {meta,a}=graph,deck=new Set(bridges.a.e_id),out=[]
 let offset=0
 for(let e=0;e<a.e_n.length;e++){
  const begin=offset,n=a.e_n[e];offset+=n*2
  const cls=meta.classes[a.e_cls[e]]
  if(deck.has(e)||a.e_flag[e]&134||!['residential','primary','secondary','tertiary','unclassified','living_street','busway','service'].includes(cls))continue
  const side=min(3.6,a.e_wl[e]*.073,a.e_wr[e]*.073)
  if(side<1.35)continue
  const pts=[]
  let len=0
  for(let k=0;k<n;k++){
   const x=a.e_pts[begin+2*k]/10,z=a.e_pts[begin+2*k+1]/10
   if(k)len+=hypot(x-pts[k-1].x,z-pts[k-1].z)
   pts.push({x,z,len})
  }
  let j=1
  for(let d=max(8,a.e_sa[e]/10+3)+offsetAlong;d<len-max(8,a.e_sb[e]/10+3);d+=3){
   while(pts[j].len<d)j++
   const p=pts[j-1],q=pts[j],l=q.len-p.len
   if(l<.01)continue
   const dx=(q.x-p.x)/l,dz=(q.z-p.z)/l
   const x=p.x+dx*(d-p.len),z=p.z+dz*(d-p.len)
   const u=dz*side,v=-dx*side
   const y=probe(x,z),left=probe(x+u,z+v),right=probe(x-u,z-v)
   if(!Number.isFinite(y+left+right)||min(y,left,right)<1)continue
   out.push({x,z,u,v,side,dx,dz,y,edge:e,diff:left-right,street:meta.names[a.e_name[e]]})
  }
 }
 return out
}
// Bilinear weights in one common lattice. A correction on an edge must
// also appear in every adjoining tile and its normal-sampling border.
function lattice(x,z,sign,m){
 const t=at(x,z),i=floor(x/4),j=floor(z/4)
 const ix=i-t.i*64+1,iz=j-t.j*64+1
 const h=t.pavement(x,z,ROAD)
 // The visible cut triangles interpolate from the four surrounding
 // elevations. Compute their exact coefficients with unit perturbations.
 for(let a=0;a<2;a++)for(let b=0;b<2;b++){
  const id=key(i+a,j+b),k=(iz+b)*67+ix+a,prior=t.h[k]
  t.h[k]=prior+1
  const w=t.pavement(x,z,ROAD)-h
  t.h[k]=prior
  m.set(id,(m.get(id)??0)+sign*w)
 }
 return m
}
// Lincoln Boulevard passes under two short Presidio Parkway spans. Cut
// the lower road on the lattice used for tyres, mesh and props. Blend
// the two approaches to each upper deck back into the surrounding hill.
function lincolnUnderpass(spans,bridges,nodes){
 assert(spans.length===2,'Review Lincoln Boulevard underpass after city import')
 const [a,b]=spans,x=(a.x+b.x)/2,z=(a.z+b.z)/2
 const gap=hypot(a.x-b.x,a.z-b.z),dx=(b.x-a.x)/gap,dz=(b.z-a.z)/gap
 const ends=spans.map(({id,dz})=>{
  const i=bridges.a.e_id.indexOf(id)
  assert(i>=0,'Expected a deck above Lincoln Boulevard')
  const start=bridges.a.e_n.subarray(0,i).reduce((s,n)=>s+n,0)
  const pair=[bridges.a.y[start]/100,bridges.a.y[start+bridges.a.e_n[i]-1]/100]
  return dz>0?pair:pair.reverse()
 })
 const floorY=min(...ends.flat())-1.65-4.4 // girder and vehicle clearance
 assert(gap>17&&gap<24&&abs(floorY-at(x,z).height(x,z))<5,'Check Presidio span heights')
 const ease=f=>{f=max(0,min(1,f));return f*f*(3-2*f)}
 for(let i=floor(x/4)-18;i<=floor(x/4)+18;i++)for(let j=floor(z/4)-18;j<=floor(z/4)+18;j++){
  const u=i*4-x,v=j*4-z,s=u*dx+v*dz,lateral=v*dx-u*dz,side=abs(lateral)
  const exit=max(0,abs(s)-18)
  if(exit>=44||side>29)continue
  const id=key(i,j),n=nodes.get(id)??{value:0},y=at(i*4,j*4).height(i*4,j*4)+n.value
  const target=floorY+(s<0 ? .16 : .092)*(exit-5*(1-Math.exp(-exit/5)))
  const road=y+min(0,target-y)*(1-ease((exit-29)/15))
  const bank=ends[+(s>0)][+(lateral>0)]+parkwayRise
  const top=y+(bank-y)*(1-ease((side-20)/9))*(1-ease(exit/12))
  const value=road+(top-road)*ease((side-8.5)/5.3)
  if(abs(value-y)>.001){n.value+=value-y;nodes.set(id,n)}
 }
}
// Sample the actual pavement faces after fitting the hill. A pair of
// sloping triangles can still form a small crest through the middle of
// an otherwise level lane. Limit changes of slope, never the hill itself.
function roundPeaks(rows,a,nodes,fixed){
 const corrections=new Map(),limits=[]
 const original=new Map()
 for(const {data:t} of tiles.values()){
  original.set(t,t.h.slice())
  for(let k=0;k<t.h.length;k++){
   const n=nodes.get(key(t.i*64+k%67-1,t.j*64+floor(k/67)-1))
   if(n)t.h[k]+=n.value
  }
 }
 function limit(x,z,dx,dz,l,r){
  const mid=probe(x,z),left=probe(x-l*dx,z-l*dz),right=probe(x+r*dx,z+r*dz)
  if(!Number.isFinite(mid+left+right))return
  const slope=(left-mid)/l+(right-mid)/r
  if(abs(slope)<.072)return
  const m=lattice(x,z,-1/l-1/r,new Map())
  lattice(x-l*dx,z-l*dz,1/l,m)
  lattice(x+r*dx,z+r*dz,1/r,m)
  const terms=[]
  let norm=.003
  for(const [id,w] of m){
   if(fixed.has(id)||abs(w)<.0001)continue
   if(!corrections.has(id))corrections.set(id,{delta:0})
   terms.push([corrections.get(id),w])
   norm+=w*w
  }
  limits.push({terms,norm,slope})
 }
 for(const {x,z,edge,dx,dz} of rows){
  const l=.092*a.e_wl[edge],r=.092*a.e_wr[edge]
  for(const d of [0,1.5]){
   const X=x+dx*d,Z=z+dz*d
   limit(X,Z,-dz,dx,l,r)
   limit(X,Z,dx,dz,4,4)
  }
 }
 for(const [t,h] of original)t.h.set(h)
 for(let pass=0;pass<8;pass++)for(const {terms,norm,slope} of limits){
  let error=slope
  for(const [n,w] of terms)error+=n.delta*w
  const step=.68*(error-clamp(error,.077))/norm
  for(const [n,w] of terms)n.delta=clamp(n.delta-w*step,.16)
 }
 for(const [id,{delta}] of corrections)if(abs(delta)>.002){
  nodes.set(id,{value:(nodes.get(id)?.value??0)+delta})
 }
}
function align(rows,spans,bridges,graph){
 const nodes=new Map(),constraints=[],focus=[],faces=[]
 function constrain(m,base,band,group=base===0?focus:constraints){
  const terms=[];let norm=0
  for(const [id,w] of m){
   if(abs(w)<.0001)continue
   if(!nodes.has(id))nodes.set(id,{value:0})
   terms.push([nodes.get(id),w]);norm+=w*w
  }
  if(terms.length)group.push({terms,norm,base,band})
 }
 // The kerb lane can be several metres beyond the traffic lanes. Use
 // each parking heading as a second cross-section, without flattening
 // the longitudinal grade. Keep the centre of the street authoritative.
 for(const {data:t} of tiles.values()){
  const a=t.a
  for(let k=0;k<(a.c_seed?.length??0);k++){
   const yaw=a.c_yaw[k]*Math.PI/32768,dx=Math.sin(yaw),dz=Math.cos(yaw)
   const X=t.x0+a.c_pos[2*k]/50,Z=t.z0+a.c_pos[2*k+1]/50
   for(const d of [0,-1.34,1.34]){
    const x=X+dx*d,z=Z+dz*d,u=dz*.9,v=-dx*.9
    const l=probe(x+u,z+v),r=probe(x-u,z-v)
    if(!Number.isFinite(l+r)||min(l,r)<1||abs(l-r)<.17)continue
    constrain(lattice(x+u,z+v,1,lattice(x-u,z-v,-1,new Map())),l-r,.114)
   }
  }
 }
 for(const {x,z,u,v,side,diff} of rows){
  if(abs(diff)<.10*side)continue
  constrain(lattice(x+u,z+v,1,lattice(x-u,z-v,-1,new Map())),diff,.083*side)
  // Two halves of a divided hillside street can have inconsistent
  // source elevations. Allow slightly more movement on severe banks.
  const band=.055+min(1.55,max(0,abs(diff)/side-.5)*1.35)
  constrain(lattice(x,z,1,new Map()),0,band)
 }
 // Opposite samples can have equal height and still hide a sharp
 // ridge between them. Fit the transverse derivatives of both triangle
 // halves along steep sections, including the approaches to a bend.
 const cells=new Set()
 for(const {x,z,u,v,side,diff,dx,dz} of rows){
  if(abs(diff)<.56*side)continue
  for(const w of [-1,0,1])for(const f of [-1.5,0,1.5]){
   const X=x+u*w+dx*f,Z=z+v*w+dz*f
   const i=floor(X/4),j=floor(Z/4),id=key(i,j)
   if(cells.has(id)||at(X,Z)?.surface(X,Z)!==ROAD)continue
   cells.add(id)
   const t=at(X,Z),y=(a,b)=>t.height(4*(i+a),4*(j+b))
   const a=y(0,0),b=y(1,0),c=y(0,1),d=y(1,1)
   if(min(a,b,c,d)<1)continue
   const face=(o,left,down,h,hx,hz,r)=>{
    const m=new Map([[o,r*(dx-dz)],[left,r*dz],[down,-r*dx]])
    constrain(m,r*((hx-h)*dz-(hz-h)*dx),.26,faces)
    // Preserve hills while limiting the new ridge at a merge or hairpin.
    const along=new Map([[o,-r*(dx+dz)],[left,r*dx],[down,r*dz]])
    constrain(along,r*((hx-h)*dx+(hz-h)*dz),1.18,faces)
   }
   face(id,id+1,id+32768,a,b,c,1)
   face(id+32769,id+32768,id+1,d,c,b,-1)
  }
 }
 // Constrained least-change fit. Diffuse the displacement, never the
 // original heights. This preserves crests and eases into adjoining yards.
 // Protect nearby centre lines as well, including the far side of a bend.
 for(const {x,z,side,diff} of rows){
  const id=key(floor(x/4),floor(z/4))
  if(abs(diff)<.10*side&&[0,1,32768,32769].some(d=>nodes.has(id+d)))constrain(lattice(x,z,1,new Map()),0,.065)
 }
 for(let i=0;i<16;i++){
  for(const {terms,norm,base,band} of constraints){
   let error=base
   for(const [n,w] of terms)error+=n.value*w
   const step=.65*(error-clamp(error,band))/(norm+.038)
   for(const [n,w] of terms)n.value=clamp(n.value-w*step,3.35)
  }
  for(const {terms,norm,band} of focus){
   let error=0
   for(const [n,w] of terms)error+=n.value*w
   const step=.82*(error-clamp(error,band))/(norm+.01)
   for(const [n,w] of terms)n.value=clamp(n.value-w*step,3.35)
  }
  for(const {terms,norm,base,band} of faces){
   let error=base
   for(const [n,w] of terms)error+=n.value*w
   const step=.63*(error-clamp(error,band))/(norm+.04)
   for(const [n,w] of terms)n.value=clamp(n.value-w*step,3.35)
  }
  for(const [id,n] of nodes){
   let near=0
   for(const d of [-1,1,-32768,32768])near+=nodes.get(id+d)?.value??0
   n.next=n.value*.87+.03*near
  }
  for(const n of nodes.values())n.value=n.next
 }
 // Taper corrections at the shoulder so a cut into a hillside cannot
 // end abruptly at the first pavement polygon.
 const fringe=new Map()
 for(const [id,n] of nodes)if(abs(n.value)>.16)for(const d of [-1,1,-32768,32768]){
  if(!nodes.has(id+d))fringe.set(id+d,(fringe.get(id+d)??0)+n.value*.215)
 }
 for(const [id,value] of fringe)nodes.set(id,{value})
 const fixed=fitHills({graph,bridges,at,key,nodes,rows,spans})
 roundPeaks(rows,graph.a,nodes,fixed)
 lincolnUnderpass(spans,bridges,nodes)
 fitUnderpasses({graph,bridges,at,key,nodes})
 let changed=0
 for(const n of nodes.values()){n.cm=round(n.value*100);if(abs(n.cm)<2)n.cm=0;if(n.cm)changed++}
 for(const t of tiles.values()){
  const changes=[]
  for(let b=0;b<67;b++)for(let a=0;a<67;a++){
   const id=key(t.i*64+a-1,t.j*64+b-1),cm=nodes.get(id)?.cm
   if(cm)changes.push(b*67+a,cm)
  }
  if(changes.length)t.fit.sfGrade=changes
 }
 return changed
}
const roads=()=>({over8pct:0,over12pct:0,worst:worst(),centerOver20cm:0})
function measure(rows,after){
 const r=roads()
 for(const {x,z,u,v,side,y,diff,street} of rows){
  const slope=abs(after?probe(x+u,z+v)-probe(x-u,z-v):diff)/(2*side)
  assert(Number.isFinite(slope))
  if(slope>.08)r.over8pct++
  if(slope>.12)r.over12pct++
  if(abs(probe(x,z)-y)>.2)r.centerOver20cm++
  if(slope>.12)note(r.worst,slope,{x:metre(x),z:metre(z),street})
 }
 return r
}
// Independent stations halfway between fitted sections. Check both
// halves separately so a peaked centre cannot hide a transverse fold.
function carriageway(rows,{a}){
 const stats={samples:0,outerLaneOver8pct:0,ridgeOver11pct:0,gradeChangeOver11pct:0}
 for(const {x,z,dx,dz,edge} of rows){
  const l=.92*a.e_wl[edge]/10,r=.92*a.e_wr[edge]/10
  const left=probe(x+l*dz,z-l*dx),right=probe(x-r*dz,z+r*dx)
  const y=probe(x,z),back=probe(x-4*dx,z-4*dz),ahead=probe(x+4*dx,z+4*dz)
  if(!Number.isFinite(left+right+y+back+ahead))continue
  stats.samples++
  const a1=(left-y)/l,a2=(y-right)/r
  if(max(abs(a1),abs(a2))>.08)stats.outerLaneOver8pct++
  if(abs(a1-a2)>.11)stats.ridgeOver11pct++
  if(abs(back+ahead-2*y)>.44)stats.gradeChangeOver11pct++
 }
 return stats
}
function apply(t){
 const a={...t.source.a}
 for(const [name,values] of Object.entries(t.fit))a[name]=Int16Array.from(values)
 t.data=new TileData(t.i,t.j,{meta:t.source.meta,a})
 t.data.ramps=t.cuts
}
function seams(){
 let samples=0, mismatched=0, road=0
 for(const {i,j,data:t} of tiles.values())for(const [dx,dz] of [[1,0],[0,1]]){
  const other=tiles.get(key(i+dx,j+dz))?.data
  if(!other)continue
  for(let k=0;k<67;k++)for(let b=0;b<3;b++){
   const a=dx?k*67+64+b:(64+b)*67+k,adj=dx?k*67+b:b*67+k
   if(t.h[a]!==other.h[adj]){
    mismatched++
    if(b===1){
     const x=t.x0+4*(dx?64:k-1),z=t.z0+4*(dz?64:k-1)
     if(t.surface(x-.02*dx,z-.02*dz)===ROAD&&other.surface(x+.02*dx,z+.02*dz)===ROAD)road++
    }
   }
   samples++
  }
 }
 return {samples,mismatched,road}
}
export async function fit(unpack,write,roads){
 const load=async path=>{
  hash.update(path).update(readFileSync('public/'+path))
  return unpack(path)
 }
 const graph=await load('world/graph.bin'),bridges=await load('bridges/bridges.bin')
 for(const name of readdirSync('public/world/tiles').filter(x=>x.endsWith('.bin')).sort()){
  const id=name.slice(0,-4),[i,j]=id.split('_').map(Number)
  const source=await load('world/tiles/'+name)
  const t={i,j,id,source,fit:{}}
  apply(t)
  if(t.data.a.c_seed?.length||t.data.a.b_h?.length){
   ground(t.data,0)
   t.cuts=t.data.ramps
  }
  tiles.set(key(i,j),t)
 }
 const spans=fitParkway(graph)
 const rows=sections(graph,bridges)
 const report={revision:JSON.parse(readFileSync('city.lock.json')).revision,sources:hash.digest('hex'),tiles:tiles.size,sections:rows.length,original:measure(rows,false)}
 const check=sections(graph,bridges,1.5)
 report.midpoints=check.length
 report.original.intermediate=measure(check,false)
 report.original.carriageway=carriageway(check,graph)
 report.original.seams=seams()
 report.gridCorrections=align(rows,spans,bridges,graph)
 for(const t of tiles.values())apply(t)
 report.corrected=measure(rows,true)
 report.corrected.intermediate=measure(check,true)
 report.corrected.carriageway=carriageway(check,graph)
 report.corrected.seams=seams()
 assert.deepEqual(report.original.seams,report.corrected.seams)
 console.log('Roads',report.sections,report.gridCorrections,report.original.over8pct,report.corrected.over8pct,report.corrected.centerOver20cm)
 const foot=fitWalkways(roads,bridges,at)
 report.footbridges=foot.report
 console.log('Footbridges',foot.report.spans,'kept',foot.report.kept,'removed',foot.fit.omit.length,'blocked posts',foot.report.posts.length)
 await inspect(report)
 const {original:a,corrected:b}=report
 assert(report.tiles>2000&&rows.length>400000&&a.buildings.checked>150000&&a.cars.parked>200000,'Unexpectedly small city sample')
 assert(b.over8pct<=a.over8pct&&b.intermediate.over8pct<=a.intermediate.over8pct,'Road slope regression')
 console.log('Carriageway',a.carriageway,b.carriageway)
 for(const metric of ['outerLaneOver8pct','ridgeOver11pct','gradeChangeOver11pct']){
  assert(b.carriageway[metric]<=a.carriageway[metric],'Carriageway regression '+metric)
 }
 assert(b.buildings.gapOver5cm<=a.buildings.gapOver5cm,'Foundation regression')
 assert(b.cars.sinkOver4cm<=a.cars.sinkOver4cm&&b.cars.hoverOver8cm<=a.cars.hoverOver8cm,'Tyre regression')
 assert(b.cars.parked>=.97*a.cars.parked,'More than 3% of kerb spaces rejected')
 const files={'tools/footbridge-fit.json':JSON.stringify(foot.fit,null,2)+'\n','city-audit.json':JSON.stringify(report,null,2)+'\n','tools/city-fit.json':JSON.stringify(Object.fromEntries([...tiles.values()].filter(t=>Object.keys(t.fit).length).map(t=>[t.id,t.fit])))+'\n'}
 for(const [path,data] of Object.entries(files)){
  if(write){writeFileSync(path+'.tmp',data);renameSync(path+'.tmp',path)}
  else assert(readFileSync(path,'utf8')===data,'Out of date '+path+' — run pnpm run city:fit')
 }
}
const buildingsSummary=()=>({checked:0,raisedExcluded:0,gapOver5cm:0,worst:[]})
function foundations(t,result,fix){
 const table=[]
 for(const b of buildings(t.data)){
  if(b.min>1||b.kind===10){result.raisedExcluded++;continue}
  let lowest=Infinity,x,z
  const r=b.rings[0],q=r.pts
  for(let i=0;i<q.length;i+=2){
   const end=(i+2)%q.length,dx=q[end]-q[i],dz=q[end+1]-q[i+1]
   const count=max(1,ceil(hypot(dx,dz)/1.5))
   for(let k=0;k<count;k++){
    const u=t.data.x0+q[i]+dx*k/count,v=t.data.z0+q[i+1]+dz*k/count
    const tile=at(u,v)
    if(!tile)continue
    const ground=tile.pavement(u,v,undefined,true)
    if(ground<lowest){lowest=ground;x=u;z=v}
   }
  }
  if(!Number.isFinite(lowest))continue
  result.checked++
  const gap=b.base-lowest
  if(gap>.05){
   result.gapOver5cm++
   note(result.worst,gap,{tile:t.id,id:b.id,x:metre(x),z:metre(z)})
  }
  // Extend just the foundation. Roof heights, entrance levels, bridges,
  // intentionally raised parts and waterfront voids are left alone.
  if(fix&&gap>-.04&&gap<9)table.push(b.n,floor((lowest-.14)*100))
 }
 if(table.length)t.fit.sfBase=table
}
const carsSummary=()=>({parked:0,unsupported:0,sinkOver4cm:0,hoverOver8cm:0,rollOver15pct:0,worst:[]})
// Try moving within the same space, perpendicular to its heading. Reject
// corners, moves over the kerb, neighbouring spaces and tile crossings.
function repark(t,id,x,z,K){
 const a=t.data.a,yaw=a.c_yaw[id]*Math.PI/32768,s=Math.sin(yaw),c=Math.cos(yaw)
 const height=(u,v)=>at(u,v)?.pavement(u,v,undefined,true)
 const pose={y:0,roll:0,pitch:0}
 for(const step of [.12,-.12,.24,-.24,.36,-.36]){
  const px=round((x-t.data.x0+c*step)*50),pz=round((z-t.data.z0-s*step)*50)
  if(min(px,pz,12800-px,12800-pz)<280)continue
  const X=t.data.x0+px/50,Z=t.data.z0+pz/50
  if(!tyrePlane(pose,K,X,Z,s,c,height)||abs(pose.roll)>.16||abs(pose.pitch)>.35)continue
  let safe=true
  for(const f of [K.rear,0,K.front])for(const l of [K.track,-K.track]){
   const u=X+s*f+c*l,v=Z+c*f-s*l
   const err=height(u,v)-pose.y-f*pose.pitch-l*pose.roll
   if(at(u,v)?.surface(u,v)!==ROAD||!Number.isFinite(err)||abs(err)>.042)safe=false
  }
  if(!safe)continue
  for(let j=0;j<a.c_seed.length;j++){
   if(j===id)continue
   const dx=(px-a.c_pos[2*j])/50,dz=(pz-a.c_pos[2*j+1])/50
   if(abs(dx*c-dz*s)<2.4&&abs(dx*s+dz*c)<K.len/2+2.8){safe=false;break}
  }
  if(safe){(t.fit.sfSpot??=[]).push(id,px,pz);return}
 }
}
function fitEdges(t){
 const a=t.data.a,ids=[],table=[]
 if(!a.c_seed?.length||!a.c_pos.some(x=>min(x,12800-x)<160))return 0
 const surface=(x,z)=>at(x,z)?.pavement(x,z,undefined,true)
 const lot=parked(t.data,0,ids,false,surface)
 if(!lot)return 0
 for(let i=0;i<lot.n;i++){
  const o=i*10,c=lot.cars,x=c[o],z=c[o+2]
  if(min(x,z,256-x,256-z)>3.2)continue
  table.push(ids[i],round(c[o+1]*100))
  for(let j=0;j<4;j++)table.push(round(c[o+3+j]*32766))
  for(let j=0;j<4;j++)table.push(round(lot.travel[4*i+j]*1000))
 }
 if(table.length){t.fit.sfEdge=table;apply(t)}
 return table.length/10
}
function cars(t,result,fix,raw=false,tryMoves=false){
 const ids=[],lot=parked(t.data,0,ids,raw)
 if(!lot)return
 const lift=new Int16Array(t.data.a.c_seed.length),skip=[]
 for(let i=0;i<lot.n;i++){
  const a=lot.cars,o=i*10,x=t.data.x0+a[o],z=t.data.z0+a[o+2],y=a[o+1],K=KINDS[a[o+9]]
  const u=a[o+3],v=a[o+4],w=a[o+5],s=a[o+6]
  // Transform the nominal tyre contacts using the worker's actual quaternion.
  const lx=1-2*(v*v+w*w),ly=2*(u*v+s*w),lz=2*(u*w-s*v)
  const fx=2*(u*w+s*v),fy=2*(v*w-s*u),fz=1-2*(u*u+v*v)
  let sink=-Infinity,gap=-Infinity,j=0
  for(const f of [K.front,K.rear])for(const l of [K.track,-K.track]){
   const X=x+fx*f+lx*l,Z=z+fz*f+lz*l
   const h=at(X,Z)?.pavement(X,Z,undefined,true)
   const d=h-(y+fy*f+ly*l+lot.travel[4*i+j++])
   gap=max(gap,-d);sink=max(sink,d)
  }
  result.parked++
  if(!Number.isFinite(sink))result.unsupported++
  if(sink>.04)result.sinkOver4cm++
  if(gap>.08)result.hoverOver8cm++
  if(abs(ly)>.15)result.rollOver15pct++
  if(sink>.04)note(result.worst,sink,{tile:t.id,x:metre(x),z:metre(z),kind:K.id})
  if(!fix)continue
  // A rigid chassis can't straddle a wall. Reject an impossible space
  // before either the render list or the solid obstacle list is built.
  const why=!Number.isFinite(sink)?'unsupported':sink+gap>.106?'twisted':abs(ly)>.30?'bank':abs(fy)>.43?'steep':abs(sink)>.25?'edge':null
  if(tryMoves){
   if(why)repark(t,ids[i],x,z,K)
   continue
  }
  if(why){
   result.reasons??={};result.reasons[why]=(result.reasons[why]??0)+1
   skip.push(ids[i]);continue
  }
  const adjust=max(sink-.029,min(.067-gap,0))
  if(abs(adjust)>.002)lift[ids[i]]=round(adjust*1000)
 }
 if(tryMoves)return
 if(skip.length)t.fit.sfSkip=skip
 if(lift.some(v=>v))t.fit.sfLift=[...lift]
}
async function inspect(report){
 const totals={boundarySpaces:0,reparked:0,foundations:0,parkingAdjusted:0,impossibleSpaces:0}
 for(const side of ['original','corrected']){
  const r=report[side]
  r.buildings=buildingsSummary();r.cars=carsSummary()
  if(side==='original'){
   for(const t of tiles.values()){t.data=new TileData(t.i,t.j,t.source); t.data.ramps=t.cuts}
  }else{
   for(const t of tiles.values())apply(t)
   const base=buildingsSummary(),park=carsSummary()
   for(const t of tiles.values())totals.boundarySpaces+=fitEdges(t)
   const candidates=carsSummary()
   for(const t of tiles.values())cars(t,candidates,true,false,true)
   for(const t of tiles.values())if(t.fit.sfSpot){
    totals.reparked+=t.fit.sfSpot.length/3
    apply(t)
   }
   for(const t of tiles.values()){
    foundations(t,base,true);cars(t,park,true)
    totals.foundations+=(t.fit.sfBase?.length??0)/2
    totals.parkingAdjusted+=t.fit.sfLift?.filter(Boolean).length??0
    totals.impossibleSpaces+=t.fit.sfSkip?.length??0
   }
   totals.exclusions=park.reasons??{}
   for(const t of tiles.values())apply(t)
  }
  for(const t of tiles.values()){foundations(t,r.buildings,false);cars(t,r.cars,false,side==="original")}
  console.log(side,r.buildings.checked,r.buildings.gapOver5cm,r.cars.parked,r.cars.sinkOver4cm,r.cars.hoverOver8cm,r.cars.rollOver15pct)
 }
 report.repairs=totals
 console.log(totals)
}
