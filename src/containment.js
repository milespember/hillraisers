// Assign the close group together. Prefer the current side and avoid
// crossing through the bike. Prune assignments that already cost more.
import {abs,min,max,cos,sin} from './maths.js'

export function assignStations(cars,p,slow,room){
 const f=sin(p.yaw),g=-cos(p.yaw)
 const group=cars.map(u=>{
  const x=u.x-p.x,z=u.z-p.z
  return {u,a:x*f+z*g,l:z*f-x*g}
 })
 if(!group.length)return
 const slots=[]
 const add=(name,a,l)=>slots.push({name,a,l})
 const left=room(-1),right=room(1)
 const ahead=group.some(o=>o.a>3.5)
 const front=slow?4.75:12+min(4,abs(p.v)*.17)
 const rear=slow?-4.75:-7
 const open=left||right
 // A flank slot is a passing lane as well. With no passing lane,
 // line up behind unless a unit is already beyond the bike.
 if(ahead||group.length>=3&&open)add('front',front,0)
 if(!open||slow||group.length>slots.length+Number(left)+Number(right))add('rear',rear,0)
 if(left)add('left',.55,-2.85)
 if(right)add('right',-.55,2.85)
 for(let i=1;slots.length<group.length;i++)add('queue'+i,rear-i*6.6,0)
 let best=Infinity,pick
 const used=[]
 function visit(i,cost){
  if(cost>=best)return
  if(i===group.length){best=cost;pick=used.slice();return}
  const {u,a,l}=group[i]
  for(const s of slots){
   if(used.includes(s))continue
   const cross=l*s.l< -1||abs(l)<2&&abs(s.l)<2&&a*s.a<0
   const change=u.station&&u.station.name!==s.name
   const missed=cos(u.yaw-p.yaw)*(s.a-a)<-3
   const rank=abs(a-s.a)+.045*(a-s.a)**2+abs(l-s.l)*1.6+(cross?10:0)+(change?4:0)+(missed?5:0)
    +(s.name==='front'&&a<0?max(0,4-abs(l)):0)
   used.push(s);visit(i+1,cost+rank);used.pop()
  }
 }
 visit(0,0)
 group.forEach(({u,l},i)=>{
  const s=pick[i]
  if(u.station?.name!==s.name)u.plan=0
  u.station=s
  if(s.l)u.flank=Math.sign(s.l)
  else if(s.name==='front')u.flank=left&&right?(l<0?-1:1):left?-1:right?1:0
  else u.flank=0
 })
}
