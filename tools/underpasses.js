// The 4 m terrain raster blends the upper side streets into sunken travel
// lanes. Fit one continuous longitudinal profile to the lower carriageway
// and put the original bridge abutments back on the upper street grade.
// All heights here are world metres relative to the bundled city survey.
import {rampBed} from '../src/core/stacked'
import assert from 'node:assert/strict'
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
const {abs,hypot}=Math
export function fitUnderpasses({graph,at,key,nodes}){
 const {a,meta}=graph
 function strip(id,name,cx,cz,slope,start,end,width,profile){
  assert.equal(meta.names[a.e_name[id]],name,'Check the underpass survey after a city update')
  const scale=hypot(1,slope)
  const r=Math.ceil((Math.max(abs(start),abs(end))+width)/4)
  for(let i=Math.floor(cx/4)-r;i<=Math.ceil(cx/4)+r;i++){
   for(let j=Math.floor(cz/4)-r;j<=Math.ceil(cz/4)+r;j++){
    const x=i*4,z=j*4,s=(x-cx+(z-cz)*slope)/scale,v=(z-cz-(x-cx)*slope)/scale
    if(s<=start||s>=end||abs(v)>=width)continue
    const index=key(i,j),base=at(x,z).height(x,z),y=base+(nodes.get(index)?.value??0)
    const next=profile(s,v,y)
    nodes.set(index,{value:next-base})
   }
  }
 }
 // The two north approaches sit on the high side of the interchange.
 // Keep the through lane below the whole fork, including the shoulders.
 strip(22262,'',2840.8,2300.5,2.26,-39,9,10,(s,v,y)=>rampBed(112,s,v,y))
 strip(22263,'',2851.4,2297.8,1.42,-39,9,10,(s,v,y)=>rampBed(97,s,v,y))
 strip(98,'',2879.44,2305.85,-.30,-44,44,10,(s,v,y)=>rampBed(98,s,v,y))
 // The outbound Potrero approach runs between the lower 98 ramp and
 // the higher 22263 approach. Carry the deck grade across its full width
 // to the bike lane and ease into the street before the next junction.
 strip(6516,'',2867.7,2295.2,.86,-48,14,14,(s,v,y)=>{
  const d=-s,offset=v+Math.max(0,d-15)**2*.005
  const grade=8+.021*d+.087*Math.min(0,d)
  const shoulder=8.7-1.7*ease((d-2)/10)
  const across=ease((offset+13)/6)*ease((shoulder-offset)/3)
  const along=ease((48-d)/12)*ease((d+14)/8)
  // Let the lower road pass beneath the new abutment.
  const clearance=ease((13.57-.84*s-.54*v-5)/4)
  return mix(y,grade,across*along*clearance)
 })
 // The plaza sits over BART. Leave space underneath the road slab
 // for the ground mesh and ramp the two street ends back to its grade.
 strip(18769,'Cyril Magnin Street',2578.85,-1577.6,1.012,-23,23,13,(s,v,y)=>{
  const bed=11.155-.024*s-.11*ease((7-abs(s))/4)
  return mix(y,bed,ease((23-abs(s))/13)*ease((13-abs(v))/4))
 })
 // Round the crest beyond the Lincoln flyovers. The original shoulder
 // tugs the outer lane uphill where the street turns beneath the trees.
 strip(5397,'Lincoln Boulevard',-3297.46,-3982.48,-1.135,-24,24,11,(s,v,y)=>{
  const grade=53.30-.134*s-.0025*s*s
  return mix(y,grade,ease((24-abs(s))/11)*ease((11-abs(v))/4))
 })
 // Masonic has a continuous surface crossing. Blend the two ends of
 // Geary into it without carving a false trench across the junction.
 strip(4768,'Geary Boulevard',-794,-1384,-.068,-203,189,23,(s,v,y)=>{
  const west=s<0,dist=abs(s),across=abs(v+(west ? .065*(dist-80):.09*(dist-80)))
  const t=west?(dist-56)/132:(dist-45)/137
  const level=west?83.9-4.55*ease(t):83.4-9.35*ease(t)
  return mix(y,level,ease((dist-34)/20)*ease(((west?203:189)-dist)/35)*ease((22-across)/10))
 })
}
