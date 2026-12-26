// Resolve the actual footprints separately from the crew's predictive steering.
// All actors look down -Z. Cars are heavier, a parked roadblock is fixed.
import {sin,cos,abs,max,min,clamp} from './maths.js'
import {footprintContact} from './patrolContact.js'
import {rail} from './bodywork.js'

const halfWidth=a=>a.type==='cop'?1.09:a.type==='atv'?.69:.43
const halfLength=a=>a.type==='cop'?2.7:1.09
export function crewOverlap(a,b){
 if(abs(a.x-b.x)>4.3||abs(a.z-b.z)>4.3||abs(a.y-b.y)>1.76)return null
 return footprintContact(a,b,halfLength(a),halfWidth(a),halfLength(b),halfWidth(b))
}
function velocity(a,x,z){
 const angle=a.yaw+(a.slip||0)
 // A rider stores the starting lane offset in side. Only patrols use it for speed.
 const lateral=a.type==='cop'?a.side:a.contactSide??a.shove
 return a.v*(sin(angle)*x-cos(angle)*z)+(lateral||0)*(cos(a.yaw)*x+sin(a.yaw)*z)
}
// Preserve the lateral impulse until the tyres take it up. Discarding
// it would apply the same side impact on every tick of a glancing pass.
function impulse(a,x,z,amount){
 const delta=amount*(sin(a.yaw)*x-cos(a.yaw)*z)
 a.v=clamp(a.v-delta,min(0,a.v),max(40,a.v))
 const side=cos(a.yaw)*x+sin(a.yaw)*z
 a.contactSide=clamp((a.contactSide||0)-amount*side,-8,8)
 a.accel=0;a.nextLook=0;a.plan=0
}

export function crewSolver({player,squad,world,nextDeck,sampleHeight,barrier,shiftCar,hitPlayer,project}){
 function shift(a,dx,dz){
  if(a.type==='cop')return shiftCar(a,dx,dz)
  const x=a.x+dx,z=a.z+dz,deck=nextDeck(a,x,z),y=sampleHeight(x,z,deck)
  if(y<.7||abs(y-a.y)>.85||barrier(a,x,z)||!deck&&world.surface(x,z)===10)return false
  // Crew contact may push a bike sideways even when the steering is safe.
  if(a!==player&&deck&&project&&rail(project,deck,a,x,z,.45))return false
  const f=sin(a.yaw),g=-cos(a.yaw),r=a.type==='atv'?.67:a===player?.345:.39
  for(const d of [-.7,0,.7]){
   const o=world.collide(x+d*f,z+d*g,r,y)
   if(o.hit&&o.nx*dx+o.nz*dz<=0)return false
  }
  if(world.within(x,z,y))return false
  a.x=x;a.z=z;a.deck=deck
  if(!a.air)a.y=y
  return true
 }
 function pair(a,b){
  const c=crewOverlap(a,b)
  if(!c)return false
  const {nx,nz}=c,car=b.type==='cop'
  const d=c.depth+.004
  const ma=a.type==='atv'?.74:1,mb=b.job==='roadblock'?0:car?.12:b.type==='atv'?.74:1
  let da=d*ma/(ma+mb),db=d-da
  if(!shift(a,-nx*da,-nz*da)){da=0;db=mb?d:0}
  if(db>0&&!shift(b,nx*db,nz*db)){
   db=0
   if(shift(a,-nx*(d-da),-nz*(d-da)))da=d
  }
  const va=velocity(a,nx,nz),vb=velocity(b,nx,nz),closing=va-vb
  if(closing>.01){
   impulse(a,nx,nz,db?closing*ma/(ma+mb):max(0,va))
   if(b===player){
    hitPlayer(nx,nz,closing,max(0,-vb),da?mb/(ma+mb):1)
   }else if(car){
    if(mb){
     const kick=da?closing*mb/(ma+mb):max(0,-vb)
     b.v+=kick*(sin(b.yaw)*nx-cos(b.yaw)*nz)
     b.side+=kick*(cos(b.yaw)*nx+sin(b.yaw)*nz)
     b.plan=0
    }
   }else impulse(b,-nx,-nz,da?closing*mb/(ma+mb):max(0,-vb))
  }
  return da+db>0
 }
 return function resolveCrew(units,dt=0){
  let changed=false
  // Travel only on crew movement steps, never on repeat solver passes.
  for(const a of squad)if(a.root.visible){
   a.y=sampleHeight(a.x,a.z,a.deck)
   if(dt&&a.contactSide){
    const d=a.contactSide*dt
    if(!shift(a,d*cos(a.yaw),d*sin(a.yaw)))a.contactSide=0
    else a.contactSide-=clamp(a.contactSide,-dt*14,dt*14)
   }
  }
  for(let pass=0;pass<8;pass++){
   let moved=false
   for(let i=0;i<squad.length;i++){
    const a=squad[i]
    if(!a.root.visible)continue
    if(!(player.air&&player.lift>1.7))moved=pair(a,player)||moved
    for(let j=0;j<i;j++)if(squad[j].root.visible)moved=pair(a,squad[j])||moved
    for(const car of units)moved=pair(a,car)||moved
   }
   if(!moved)break
   changed=true
  }
  return changed
 }
}

// Scale the impulse from another rider. A crew member catching up from
// behind must not be able to throw a stationary player off the bike.
export function riderImpact(p,nx,nz,closing,own,share,knock){
 const amount=min(closing*share,own+1.4)
 if(amount>1.1&&knock({nx,nz},amount))return
 const along=sin(p.yaw)*nx-cos(p.yaw)*nz
 p.v=clamp(p.v+along*min(own,amount),-4,44)
}
