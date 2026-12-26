// The solid shape of a patrol SUV against the city. Three wide discs carry the
// sides. Small ones fill the four corners, which the old three left out, so a
// bumper could sink half a metre into a parked car or a shop front.
import {sin,cos,min,max,hypot} from './maths.js'

export const discs=[[1.55,0,1],[0,0,1],[-1.55,0,1],[2.21,.67,.35],[2.21,-.67,.35],[-2.21,.67,.35],[-2.21,-.67,.35]]
export const span=2.95
// Nothing within reach of any disc. Test worlds without the query always look closer.
export const open=(world,x,z,y)=>world.blocked?!world.blocked(x,z,span,y):false

// How far a deck's edge has to stay from the middle of the car. The city only
// puts rail colliders around the rider, so everybody else needs telling.
export const verge=1.12
// project(deck,x,z) gives the nearest point of its centre line and d, metres
// beyond the edge. Returns the spot against the rail, or null if it is not reached.
export function rail(project,deck,from,x,z,room=verge){
 const q=project(deck,x,z),over=q.d+room
 if(!(over>0)||over<project(deck,from.x,from.z).d+room-1e-4)return null
 const k=min(over,1)/max(.01,q.d+q.s.r)
 return {x:x-(x-q.x)*k,z:z-(z-q.z)*k}
}

// How deep the parked shape is in something fixed, in metres.
export function depth(world,x,z,yaw,y,dynamic=false){
 if(world.blocked&&!world.blocked(x,z,span,y,dynamic))return 0
 const f=sin(yaw),g=-cos(yaw)
 let worst=0
 for(const [d,w,r] of discs){
  const u=x+f*d-g*w,v=z+g*d+f*w,o=world.collide(u,v,r,y,dynamic)
  if(o.hit)worst=max(worst,hypot(o.x-u,o.z-v)||0)
  // Walls are thin lines. Past one, the disc is clear of it but indoors.
  if(world.within?.(u,v,y+.3))worst=max(worst,1+r)
 }
 return worst
}
