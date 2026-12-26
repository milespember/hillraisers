// Use the last sighting, never a hidden rider's position. Compare travel
// times for a direct approach and for leaving the street at different points.
import {sin,cos,abs,min,max,clamp,dist,angle} from './maths.js'

export const loose=cls=>cls>=2&&cls<=7
export const dirtLimit=cls=>cls===5?8:cls===6?9:12
const roadSpeed=24

export function interceptPlanner({world,nearbyRoads,nearest,patrol,on,barrier,sampleHeight}){
 // Sample more tightly than a cruiser's width, checking static clearance
 // along the entire cut. Moving traffic is handled by the driving planner.
 function crossing(a,b){
  if(a.deck||b.deck)return Infinity
  const length=dist(a,b),n=Math.ceil(length/1.4)
  let seconds=0,y=a.y,rough=false
  for(let i=1;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
   const cls=world.surface(x,z),h=sampleHeight(x,z,null),slope=abs(h-y)
   if(cls===10||h<.7||slope>.28+length/n*.39||barrier(a,x,z)||
      world.collide(x,z,1.24,h,false).hit)return Infinity
   const dirt=loose(cls)
   if(dirt&&!rough)seconds+=.55
   rough=dirt
   seconds+=length/n/(dirt?dirtLimit(cls)*.82:roadSpeed)+slope*.09
   y=h
  }
  return seconds
 }
 function choose(u,p){
  const distance=dist(u,p),speed=abs(p.v)
  const lead=min(speed*min(1.45,distance/23),24)
  const target={x:p.x+sin(p.yaw)*lead,z:p.z-cos(p.yaw)*lead,deck:null}
  // A likely return to pavement is better met from the street.
  if(lead>5&&nearest(target).d<1.5&&!loose(world.surface(target.x,target.z)))return null
  const off=loose(world.surface(u.x,u.z))
  // Leave a cover unit on a nearby road while the other cars pursue.
  if(!off&&u.slot%2&&speed>6&&nearest(p).d<26)return null
  for(const goal of lead>3?[target,p]:[p]){
   let best=null,time=Infinity
   const turn=(a,yaw,b)=>.85*(1-cos(angle(a,b)-yaw))
   function offer(path,entry,seconds,heading){
    if(entry.deck||seconds+dist(entry,goal)/roadSpeed>=time)return
    const cost=seconds+crossing(entry,goal)+turn(entry,heading,goal)
    if(cost<time){best=path.concat(goal);time=cost}
   }
   offer([],u,0,u.yaw)
   // A shoulder halfway along a block can beat either intersection.
   // Compare several distinct entrances so a fence cannot trap all units.
   const entries=[]
   for(const s of nearbyRoads(goal.x,goal.z,80)){
    if(!s.main||s.bridge||s.closed||s.e.tunnel||s.r<1.85||['steps','footway','pedestrian'].includes(s.e.cls))continue
    const along=q=>(q.x-s.x)*s.dx+(q.z-s.z)*s.dz,t=along(goal)
    for(const k of [t,t-19,t+19,(t+along(u))*.5]){
     const q=on(s,clamp(k,0,s.l))
     const d=dist(q,goal)
     if(d>82||entries.some(e=>dist(e.q,q)<6))continue
     entries.push({q,estimate:d/10+dist(u,q)/roadSpeed})
    }
   }
   entries.sort((a,b)=>a.estimate-b.estimate)
   for(const {q} of entries.slice(0,8)){
    const path=patrol.route(u,q)
    if(!path?.length)continue
    let from=u,heading=u.yaw,seconds=0
    for(const b of path){
     const length=dist(from,b)
     if(length>.5){
      seconds+=turn(from,heading,b)
      heading=angle(from,b)
     }
     seconds+=from===u&&off?crossing(u,b):length/roadSpeed
     from=b
    }
    offer(path,from,seconds,heading)
   }
   if(best)return best
  }
  return null
 }
 function update(u,p,now){
  if(!p||p.deck||u.deck||now-p.time>.8||!loose(world.surface(p.x,p.z))){
   u.offSince=null;u.cut=null;u.cutAt=0;return false
  }
  const d=nearest(p).d
  u.offSince??=now
  // Hold the road for a short swerve. Already committed cars can finish
  // the last few metres to the rider even as the road comes back in reach.
  const off=loose(world.surface(u.x,u.z))
  if(!off&&(now-u.offSince<.6||d<4&&p.v>4||d<4&&now-u.offSince<1.25)){
   u.cut=null;return true
  }
  if(now>=u.cutAt){
   u.cutAt=now+.34+u.slot*.037
   const previous=u.cut
   u.cut=dist(u,p)<135?choose(u,p):null
   if(!!previous!==!!u.cut){u.plan=u.repath=0}
  }
  return true
 }
 return {update,choose,crossing}
}
