// Dirt bikes are paddled backwards and the quads use reverse. A rider
// first waits for moving traffic, then checks a short swept path. No
// snapping heading, negative-speed chase steering or reversing in a stunt.
const {abs,sin,cos,max,min,sqrt}=Math
const clamp=(v,a,b)=>max(a,min(v,b))
export const vulnerable=h=>h&&['person','walker','cyclist','bike','bicycle','scooter'].includes(h.kind)
export function resetBackout(a){
 a.backout=null;a.blockedFor=0;a.retryIn=0;a.exitFor=0;a.exitYaw=0
 a.frontHit=null;a.stuck=0;a.tries=0
}
function step(q,ds,curve){
 const yaw=q.yaw+curve*ds,mid=(q.yaw+yaw)*.5
 return {x:q.x-sin(mid)*ds,z:q.z+cos(mid)*ds,yaw,deck:q.deck}
}
export function crewRecovery(clear,road){
 // Look for room to swing the nose toward the road, including the
 // opposite steering lock if a wall or another rider is on that side.
 function plan(a,goal){
  const r=road(a),x=cos(a.yaw),z=sin(a.yaw)
  const side=(r.x-a.x)*x+(r.z-a.z)*z
  const best=Math.sign(abs(side)>.8?side:(goal.x-a.x)*x+(goal.z-a.z)*z)||a.who.side
  const dir=a.tries%2?-best:best
  let option=null
  for(const curve of [dir*.24,-dir*.24,0]){
   let p=a,total=0
   for(let i=0;i<9;i++){
    const q=step(p,.3,curve)
    if(!clear(a,q,true))break
    p=q;total+=.3
   }
   if(total<1.15)continue
   const yaw=p.yaw+(curve||dir*.22)*1.15
   let score=total
   for(const d of [.65,1.3,2.1,3.1,4.2]){
    if(!clear(a,{...p,x:p.x+d*sin(yaw),z:p.z-d*cos(yaw),yaw},false))break
    score+=1.25
   }
   if(!option||score>option.score)option={remaining:total-.13,curve,yaw,score}
  }
  return option
 }
 function finish(a,depart){
  const m=a.backout
  a.backout=null;a.v=a.rate=a.accel=0;a.nextLook=a.repath=0
  a.path=[];a.follow=null;a.stuck=a.blockedFor=a.waiting=0
  a.retryIn=1.45;a.exitFor=depart?1.12:0;a.exitYaw=m.yaw
 }
 return function backout(a,goal,dt,wants){
  a.retryIn=max(0,a.retryIn-dt);a.exitFor=max(0,a.exitFor-dt)
  if(!a.backout){
   const hit=a.frontHit
   const queue=hit?.ref?.speed!=null||['car','bus','van','streetcar','cablecar'].includes(hit?.kind)
   const blocked=wants&&!vulnerable(hit)&&(a.stuck>.05||a.speedCap<.55)&&abs(a.v)<.48
   a.blockedFor=blocked?a.blockedFor+dt:0
   if(a.v>4)a.tries=0
   if(a.retryIn||a.blockedFor<(queue?2.4:.86)||abs(hit?.ref?.speed||0)>.6)return false
   a.backout=plan(a,goal)
   if(!a.backout){a.retryIn=.65;return false}
   a.tries++;a.v=0;a.accel=0;a.dodge=a.deflect=a.loft=0
  }
  const m=a.backout
  const v=min(-a.v+2.5*dt,a.type==='atv'?2.1:1.65,sqrt(4*m.remaining))
  const d=min(m.remaining,v*dt)
  // Recheck every frame. The lane may have filled since we planned.
  const q=step(a,d,m.curve)
  if(!clear(a,step(a,d+.1,m.curve),true)||!clear(a,q,true)){
   finish(a,false);return true
  }
  Object.assign(a,q,{v:-v,rate:v*m.curve,state:'Backing up'})
  m.remaining-=d
  if(m.remaining<.01)finish(a,true)
  return true
 }
}
