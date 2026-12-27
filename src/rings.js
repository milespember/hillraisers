import {lifted} from './tricks.js'

export const ringEdge=11.79
export const DONUT=0,GATE=1
export const wheelieBonus=200
export const briefings=[
 {name:'Donut zone',reward:450},
 {name:'Checkpoint',reward:350}
]
export function resetRing(m){
 m.misses=0
 m.wheelie=false
 m.inside=m.missed=m.arrived=m.approached=false
 m.progress=m.turn=m.lastTwist=m.spinDir=0
}
function miss(m){
 if(m.missed)return
 m.missed=true;m.misses++
 return 'miss'
}

// Intersect the whole physics step with the line between the posts. Either
// direction is valid so the rider can immediately turn back after a miss.
export function crossGate(m,p,x0,z0){
 const {dx,dz,half}=m.gate
 const a=(x0-m.x)*dx+(z0-m.z)*dz,b=(p.x-m.x)*dx+(p.z-m.z)*dz
 if(!((a<0&&b>=0)||(a>0&&b<=0)))return false
 const t=a/(a-b)
 return Math.abs((x0-m.x+(p.x-x0)*t)*dz-(z0-m.z+(p.z-z0)*t)*dx)<=half
}
export function rideRing(m,p,d,dt,disabled,x0,z0){
 if(m.arrived)return
 const valid=!disabled&&!p.deck
 if(m.kind===GATE){
  if(!valid){m.approached=false;return}
  // Re-arm on a new approach after passing outside the posts.
  if(m.missed&&d<24&&Math.hypot(x0-m.x,z0-m.z)>d+.001)m.missed=false
  if(d<24)m.approached=true
  if(crossGate(m,p,x0,z0)){
   m.wheelie=lifted(p)
   m.arrived=true;m.progress=1;m.missed=false
   return 'clear'
  }
  if(m.approached&&d>26){m.approached=false;return miss(m)}
  return
 }
 const inside=valid&&d<=ringEdge
 const spin=inside&&!p.air&&p.spinDir&&p.twist>0
 // Start at the zone boundary, without importing any rotation from outside.
 if(!spin||!m.inside)m.turn=0
 else if(m.spinDir!==p.spinDir||p.twist<m.lastTwist)m.turn=p.twist
 else m.turn+=p.twist-m.lastTwist
 m.lastTwist=spin?p.twist:0
 m.spinDir=spin?p.spinDir:0
 m.progress=Math.min(1,m.turn/(2*Math.PI))
 const left=m.inside&&!inside&&valid
 m.inside=inside
 if(inside)m.missed=false
 if(left)return miss(m)
 if(m.progress>=1-1e-8){m.progress=1;m.arrived=true;return 'clear'}
}
