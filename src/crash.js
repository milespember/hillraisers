// What happens when the bike hits something. A brush costs speed and sets the
// bars shaking. A second one before they settle, or a square hit, throws the
// rider. Bike and rider then keep the speed they had and slide to a stop.
import {sin,cos,abs,min,max,hypot,atan2,clamp,sm,damp} from './maths.js'
import {G,player} from './game.js'
import * as Tricks from './tricks.js'

export function createCrash({T,V,releaseRider,braceRider,riderFloor,world,sampleHeight,nextDeck,hitSound,scrape,message,effects,events,recover}){
 const body=new V(),speed=new V(),spin=new V()
 let down=null
 function reset(){
  attach()
  down=null;player.wobble=player.shove=player.wobblePhase=0
  G.downed=null;G.crashTimer=0
 }
 const velocity=()=>{
  const a=player.yaw+(player.slip||0),s=player.shove||0
  return [sin(a)*player.v+cos(player.yaw)*s,-cos(a)*player.v+sin(player.yaw)*s]
 }
 // n points from the obstacle to the bike. closing is the speed along it.
 function knock(n,closing,{by='',square=0}={}){
  const p=player
  if(G.crashTimer||p.air&&p.lift>1.2)return 'clear'
  const f=sin(p.yaw),g=-cos(p.yaw),fore=n.nx*f+n.nz*g,lat=n.nz*f-n.nx*g
  const violent=closing>(fore<-.6?7.4:9.8)||(p.wobble||0)>.62&&closing>2.4&&abs(lat)>.4
  if(violent){
   const [x,z]=velocity()
   throwRider(by==='patrol'?'Taken out':by==='car'?'Traffic collision':by==='crew'?'Rider collision':'Obstacle impact',
    {x:x+n.nx*closing*1.12,z:z+n.nz*closing*1.12,hard:closing,car:by==='car'})
   return 'down'
  }
  hitSound(min(.9,.16+closing*.06))
  events.contact?.(closing)
  p.v=clamp(p.v+closing*fore*(fore>0?.72:1.05),-4,44)
  p.shove=clamp((p.shove||0)+closing*lat*.92,-8,8)
  const jolt=clamp(closing*.072,.06,.62)*(.35+.65*abs(lat))*(1+square)
  p.wobble=min(1.25,(p.wobble||0)+jolt)
  p.rollRate+=clamp(-lat*closing*.32,-2.4,2.4)
  p.headRate-=min(1.5,closing*.16)
  G.jolt=max(G.jolt||0,min(1,closing*.11))
  if(p.wheel>.1){p.wheelRate=min(p.wheelRate||0,-.6)}
  return 'hit'
 }
 // Bars shaking at speed. Easing off settles them. Staying pinned doesn't.
 function balance(dt,gas){
  const p=player
  p.shove=damp(p.shove||0,0,p.air?.4:3.1,dt);if(abs(p.shove)<.02)p.shove=0
  if(!p.wobble)return 0
  const quick=sm(clamp((abs(p.v)-6)/12,0,1))
  const settle=(gas?.34+.42*(1-quick):1.25)+.5*(1-quick)
  p.wobble=max(0,p.wobble-dt*settle*(.55+.7*p.wobble))
  p.wobblePhase=(p.wobblePhase||0)+dt*(27+9*quick)
  if(p.wobble>1.12&&quick>.5&&!p.air){
   const [x,z]=velocity()
   throwRider('Tank slapper   ·   Ease off ↑ to settle it',{x,z,hard:6,high:true});return 0
  }
  return sin(p.wobblePhase)*p.wobble*quick
 }
 function throwRider(reason,{x,z,hard=5,high=false,car=false}){
  if(G.crashTimer)return
  const p=player,pace=hypot(x,z)
  G.carHit=car
  down={x,z,vy:p.air?p.vy:high?2.6:min(2.4,hard*.17),t:0,still:0,pace,hard,dir:atan2(x,-z),side:Math.sign(p.lean||p.shove||x*cos(p.yaw)+z*sin(p.yaw))||1,
   heading:p.yaw,spin:clamp((x*cos(p.yaw)+z*sin(p.yaw))*.34,-5,5)+(p.slip||0)*4,lean:p.lean,grit:0,bounce:0}
  G.crashTimer=9;G.downed=down
  down.kind=reason==='Recovering'?'Recovery':
   car||['Taken out','Traffic collision','Rider collision','Obstacle impact','Tree impact','Wall impact','Barrier impact'].includes(reason)?'Crash':'Wipeout'
  // Throttle is often still held at impact. It should get the bike
  // rolling after recovery, never skip the fall or the pause on the road.
  const impact=clamp((max(hard,pace)-5)/17,0,1)
  const crash=down.kind==='Crash',manual=down.kind==='Recovery'
  down.delay=manual?1.05:crash?2.6+.75*impact:1.8+.55*impact
  down.pause=manual?.32:crash?.95:.65
  down.limit=manual?3.4:crash?4.8:4.2
  down.progress=0
  down.cause=reason==='Wipeout'?'Lost control':reason==='Taken out'?'Patrol impact':reason==='Road edge'?'Left the road':reason
  message(reason)
  // A thrown rider already gets the full impact here. Never double it
  // with a glancing hit or play broken glass on a manual reset.
  if(!manual)hitSound(.96,car||reason==='Taken out'||reason==='Traffic collision'?'vehicle':'fall')
  p.v=0;p.wobble=p.shove=0;Tricks.reset(p)
  effects.breakTrail()
  detach()
  events.crash?.(reason,hard,car)
 }
 // One moving frame about the pelvis. Helmet, jacket and legs keep their
 // parent transforms. Only the two hands and sleeves release from the bike.
 function detach(){
  const p=player,d=down,group=new T.Group()
  G.scene.add(group)
  group.quaternion.copy(G.bike.quaternion)
  body.set(0,1.08,.12).applyQuaternion(group.quaternion)
  body.x+=p.x;body.y+=p.y;body.z+=p.z
  group.position.copy(body)
  group.add(G.rider);G.rider.position.set(0,-1.08,-.12)
  d.restore=releaseRider();d.group=group;d.eye=body;d.groundTime=0;d.riderDeck=p.deck
  braceRider(0,d.side,0)
  const separate=d.side*min(2.4,.65+d.hard*.12)
  speed.set(d.x*1.06+cos(p.yaw)*separate,d.vy+1.2+min(2.6,d.hard*.17),d.z*1.06+sin(p.yaw)*separate)
  spin.set(-min(7,1.8+d.pace*.22),(Math.random()-.5)*2,d.side*min(4,d.hard*.3))
 }
 function attach(){
  if(!down?.group)return
  down.restore()
  G.bike.add(G.rider);G.rider.position.set(0,0,0);G.rider.visible=true
  G.scene.remove(down.group)
 }
 // Settle onto whichever shoulder is already low. Keep the direction of
 // the spine on the pavement instead of freezing halfway through a flip.
 function restPose(group){
  const spine=new V(0,1,0).applyQuaternion(group.quaternion)
  const right=new V(1,0,0).applyQuaternion(group.quaternion)
  const shoulder=new V(0,right.y<0?-1:1,0)
  spine.y=0
  if(spine.lengthSq()<.001)spine.set(0,0,1)
  spine.normalize()
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(shoulder,spine,new V().crossVectors(shoulder,spine)))
 }
 const floorAt=(x,z)=>sampleHeight(x,z,down.riderDeck)
 // The city streams rail colliders around the front wheel. The detached
 // rider can be several metres away from that wheel. Follow each body's
 // support surface independently, even while it is high above the road.
 function slide(from,deck,v,dt,radius){
  const bike=v===down
  function rebound(nx,nz){
   const into=-(v.x*nx+v.z*nz)
   if(into<=0)return
   const impulse=into*(bike?1.3:1.25),drag=bike?.78:.9
   v.x=(v.x+nx*impulse)*drag;v.z=(v.z+nz*impulse)*drag
   if(bike){
    v.spin+=into*.35*(Math.random()<.5?-1:1)
    if(into>2)hitSound(min(.7,into*.07))
   }
  }
  const oldY=sampleHeight(from.x,from.z,deck)
  const o=world.collide(from.x+v.x*dt,from.z+v.z*dt,radius,from.y)
  let x=o.x,z=o.z
  if(o.hit)rebound(o.nx,o.nz)
  let road=nextDeck({deck,y:oldY},x,z)
  if(deck){
   // Allow adjoining spans and ramps. At an exposed edge remove the
   // outward component only, so a glancing slide continues along the rail.
   const s=road||deck
   const side=(z-s.z)*s.dx-(x-s.x)*s.dz
   const over=abs(side)+radius-(side>0?s.e.wr:s.e.wl)
   if(over>0){
    const nx=s.dz*Math.sign(side),nz=-s.dx*Math.sign(side)
    x+=nx*over;z+=nz*over
    rebound(nx,nz)
    road=nextDeck({deck,y:oldY},x,z)
   }
  }
  const y=sampleHeight(x,z,road)
  if((!road&&world.surface(x,z)===10)||abs(y-oldY)>1.4){
   const dx=from.x-x,dz=from.z-z,len=hypot(dx,dz)||1
   rebound(dx/len,dz/len)
   return {x:from.x,z:from.z,y:oldY,deck}
  }
  return {x,z,y,deck:road}
 }
 function step(dt){
  const p=player,d=down
  if(!d)return
  d.t+=dt
  const {x,z,y,deck}=slide(p,p.deck,d,dt,.52)
  p.x=x;p.z=z;p.deck=deck
  d.vy-=9.81*dt;p.y+=d.vy*dt
  const grounded=p.y<=y
  if(grounded){
   p.air=false;p.lift=0;p.y=y
   if(d.vy<-1.6){hitSound(min(.5,-d.vy*.09));d.vy*=-.24}else d.vy=0
   // A spinning frame changes its orientation relative to a hillside.
   const f=sin(p.yaw)*.72,g=-cos(p.yaw)*.72
   const slope=(u,v)=>Math.atan(clamp((sampleHeight(x+u,z+v,deck)-sampleHeight(x-u,z-v,deck))/1.44,-.52,.52))
   p.roadPitch=slope(f,g)
   d.bank=slope(-g,f)
  }
  const pace=hypot(d.x,d.z),drag=grounded?(G.weather===2?5.6:7.4):.2
  const k=pace?max(0,pace-drag*dt)/pace:0;d.x*=k;d.z*=k
  p.lean=damp(p.lean,d.side*1.36+(d.bank||0),grounded?11:4,dt)
  p.pitch=damp(p.pitch,p.roadPitch||0,grounded?14:6,dt)
  p.wheel=damp(p.wheel||0,0,9,dt);p.dive=damp(p.dive||0,0,8,dt);p.heave=damp(p.heave||0,0,8,dt)
  const heading=p.yaw
  p.yaw+=d.spin*dt;d.spin*=Math.exp(-(grounded?1.9:.3)*dt)
  // Both wheels stick out of the disc that slides. Do not sweep one through
  // a door or a wall as the frame comes round.
  if(abs(p.y-y)<1)for(const e of [.68,-.68]){
   const u=p.x+sin(p.yaw)*e,v=p.z-cos(p.yaw)*e,o=world.collide(u,v,.2,p.y)
   if(!o.hit)continue
   const nx=p.x+o.x-u,nz=p.z+o.z-v
   if(!world.collide(nx,nz,.44,p.y).hit&&nextDeck(p,nx,nz)===p.deck){p.x=nx;p.z=nz}
   else p.yaw=heading
   d.spin*=-.3
   break
  }
  if(grounded&&pace>1.4){
   d.grit+=dt*pace
   if(d.grit>.5){d.grit=0;effects.sparks?.(p.x,p.y+.12,p.z,d.x,d.z,min(1,pace/20))}
  }
  scrape(grounded?min(1,pace/18):0)
  // The rider travels independently of the sliding motorcycle.
  const rider=slide(body,d.riderDeck,speed,dt,.43)
  d.riderDeck=rider.deck
  speed.y-=9.81*dt
  body.set(rider.x,body.y+speed.y*dt,rider.z)
  const group=d.group
  if(!d.restPose){
   group.rotateX(spin.x*dt);group.rotateZ(spin.z*dt);group.rotateY(spin.y*dt)
  }else group.quaternion.slerp(d.restPose,1-Math.exp(-dt*8))
  group.position.copy(body)
  braceRider(d.t,d.side,d.groundTime)
  const floor=riderFloor(group,floorAt)
  if(body.y<=floor){
   d.groundTime+=dt
   body.y=floor
   if(speed.y<-2&&!d.restPose){speed.y*=-.19;spin.multiplyScalar(.6);hitSound(.2)}else speed.y=0
   const q=hypot(speed.x,speed.z),s=q?max(0,q-6.6*dt)/q:0
   speed.x*=s;speed.z*=s;spin.multiplyScalar(Math.exp(-3.4*dt))
   if(!d.restPose&&d.groundTime>.075)d.restPose=restPose(group)
  }
  group.position.copy(body)
  const rest=pace<1.1&&hypot(speed.x,speed.z)<1.4&&grounded&&d.groundTime>.12&&abs(speed.y)<.5
  d.still=rest?d.still+dt:0
  // Reserve the end of the meter for settling. A long downhill slide
  // has a bounded wait, but a blocked lane must still pass recover().
  const settled=min(1,d.still/d.pause)
  const elapsed=min(1,d.t/d.delay)
  const progress=min(elapsed,(elapsed+max(settled,d.t/d.limit))*.5)
  d.progress=max(d.progress,progress)
  if(d.t>=(d.retryAt||0)&&d.t>=d.delay&&(d.still>=d.pause||d.t>=d.limit))finish()
 }
 function finish(){
  scrape(0)
  if(recover()===false){
   // An active arrest can prevent the rider from getting back on.
   down.retryAt=down.t+.24
   return
  }
  reset()
 }
 return {knock,balance,throwRider,step,reset,get down(){return down}}
}
