// How a pursuit SUV drives. The body carries a real velocity, so a hard turn
// slides, a wall costs speed and a bad line ends in a wreck. A short-range
// planner rolls several arcs forward through the city's own collision data
// and takes the one that best reaches the goal. It never moves a car sideways
// or stops it dead to be polite to the rider.
import {loose,dirtLimit} from './intercept.js'
import {discs,open,depth,rail} from './bodywork.js'
import {sin,cos,abs,min,max,hypot,atan2,sqrt,clamp,damp,wrap,dist} from './maths.js'

export const HALF_LENGTH=2.55,HALF_WIDTH=1.02
const soft=new Set(['person','walker','dog','child']),frail=new Set(['bicycle','scooter','cyclist'])
const fan=[0,.22,-.22,.5,-.5,1,-1]

// Shared by the patrol cars and the rivals. size is the half width in metres,
// edge how close to the kerb the vehicle will go.
export function planner({world,nearest,barrier,others,size=1.12,edge=.7,lockout=.19,spacing=2.4}){
 // Distance a car can travel along one arc before it meets something.
 function sweep(u,curve,reach,traffic=others(u)){
  let x=u.x,z=u.z,yaw=u.yaw,cost=0,lead=0
  const wide=typeof size==='function'?size(u):size
  const pace=spacing
  for(let d=pace;d<=reach;d+=pace){
   yaw+=curve*pace
   x+=sin(yaw)*pace;z-=cos(yaw)*pace
   const y=u.y,hit=world.collide(x,z,wide,y).hit
   if(hit||barrier(u,x,z)){
    // Moving traffic ahead of us is not there any more when we arrive.
    const c=hit?.ref,away=c?.speed>1.5?(sin(c.yaw)*sin(yaw)-cos(c.yaw)*cos(yaw))*c.speed:0
    const v=max(6,u.v),meet=away>=v-1?Infinity:d*v/(v-away)
    if(meet<reach)return {free:meet,cost:cost+(soft.has(hit?.kind)?60:frail.has(hit?.kind)?22:0),lead:max(0,away)}
    if(away>0){lead=max(lead,away);continue}
   }
   for(const o of traffic){
    if(abs(o.y-u.y)>2.2)continue
    const dx=x-(o.x+sin(o.yaw)*o.v*d/max(8,u.v)),dz=z-(o.z-cos(o.yaw)*o.v*d/max(8,u.v))
    if(dx*dx+dz*dz<9)cost+=5
   }
   if(!u.deck&&!u.offroad&&u.cut?.length!==1){
    const out=nearest({x,z,deck:null}).d+edge
    if(out>0)cost+=1.6*min(3,out)
   }
  }
  return {free:reach,cost,lead:0}
 }
 function plan(u,goal,grip){
  const heading=wrap(atan2(goal.x-u.x,u.z-goal.z)-u.yaw),range=dist(u,goal)
  const look=clamp(range,5,7+u.v*.55)
  const want=clamp(2*sin(clamp(heading,-1.5,1.5))/look,-lockout,lockout)
  const lock=min(lockout,grip*1.12/max(20,u.v*u.v))
  const reach=clamp(6+u.v*u.v/(2*grip)+u.v*.28,8,46)
  let best=Infinity,line={curve:0,free:4,cost:0,lead:0}
  const traffic=others(u)
  for(const k of fan){
   const curve=clamp(want+k*max(.045,lock),-lock,lock)
   const run=sweep(u,curve,reach,traffic)
   const c=(reach-run.free)*1.35+run.cost+abs(k)*2.2+abs(curve-want)*u.v*3.1
   if(c<best){best=c;line={curve,...run,reach}}
  }
  u.curve=line.curve
  u.cap=line.free<reach?sqrt(max(0,2*9.2*(line.free-3.1)))+line.lead:60
 }
 return {plan,sweep}
}
export function pursuitCar({world,nearest,nextDeck,sampleHeight,barrier,wet,others,squad=[]}){
 // Prefer an arc around the pack without treating a motorcycle as
 // another 5.4 metre SUV in the bumper-following controller.
 const traffic=u=>others(u).concat(squad.filter(a=>a.root.visible))
 const {plan,sweep}=planner({world,nearest,barrier,others:traffic})
 const project=(deck,x,z)=>nearest({x,z,deck})
 function fresh(u){
  return Object.assign(u,{station:null,runOut:0,exitHeading:0,targetSpeed:0,driveGoal:null,offSince:null,offroad:false,cutAt:0,cut:null,struckAt:0,side:0,rate:0,curve:0,cap:60,plan:0,stuck:0,reverse:0,damage:0,wreck:0,sliding:0,smoke:0,impact:0})
 }
 // One fixed step. speed is what the driver asks for, not what he gets.
 function drive(u,goal,speed,dt,{bold=false,park=false}={}){
  const cls=u.deck?0:world.surface(u.x,u.z)
  const dirt=u.offroad=loose(cls)
  const grip=(wet()?7.9:10.6)*(u.interceptor?1.1:1)*(dirt?.54:u.clear?1.5:1)
  if(dirt){
   const limit=dirtLimit(cls)*(wet()?.81:1)
   speed=clamp(speed,-4,limit)
   // Rolling resistance keeps a fast entry from carrying road speed
   // through the field, even with the throttle held open.
   u.v*=Math.exp(-dt*(abs(u.v)>limit?.38:.13))
  }
  if(u.wreck)return coast(u,dt,grip)
  u.plan-=dt
  if(u.plan<=0){plan(u,goal,grip);u.plan=bold?.045:.09}
  let target=min(speed,bold?max(u.cap,speed*.72):u.cap),curve=u.curve
  if(!bold)target=min(target,sqrt(grip*.96/max(.0009,abs(curve))))
  // Boxed in: swing the nose round and go again.
  const behind=abs(wrap(atan2(goal.x-u.x,u.z-goal.z)-u.yaw))>2.2&&dist(u,goal)>9
  u.stuck=abs(u.v)<.7&&speed>3?u.stuck+dt:max(0,u.stuck-dt*2)
  if(park){
   u.reverse=u.stuck=0
   const dx=goal.x-u.x,dz=goal.z-u.z
   // Pure pursuit works in reverse too. Never blindly back into traffic.
   if(speed<0){
    const f=sin(u.yaw),g=-cos(u.yaw)
    curve=clamp(2*(dz*f-dx*g)/max(6,dx*dx+dz*dz),-.22,.22)
    if(world.collide(u.x-f*3,u.z-g*3,1.07,u.y).hit)target=0
   }
   if(!speed)curve=0
  }
  else if(u.reverse>0){u.reverse-=dt;target=-6.5;curve=-u.lock}
  else if(u.stuck>.85||behind&&u.v<5){
   u.reverse=1.05;u.stuck=0
   u.lock=(wrap(atan2(goal.x-u.x,u.z-goal.z)-u.yaw)<0?-1:1)*.17
  }
  // Respect a teammate's bumper even during a committed attack. Project
  // both the length and width of a crossing vehicle onto our travel axis.
  const dir=target<0?-1:1,f=sin(u.yaw)*dir,g=-cos(u.yaw)*dir
  for(const b of others(u)){
   const dx=b.x-u.x,dz=b.z-u.z,d=dx*f+dz*g
   if(d<=0||d>55||abs(b.y-u.y)>2.15)continue
   const c=cos(b.yaw-u.yaw)*dir,s=sin(b.yaw-u.yaw)*dir
   if(abs(dz*f-dx*g)>1.14+abs(c)*1.09+abs(s)*2.7)continue
   const gap=max(0,d-2.7-abs(c)*2.7-abs(s)*1.09-.32)
   const lead=max(0,b.v*c-b.side*s)
   const cap=min(lead+gap*1.8,sqrt(lead*lead+1.65*grip*gap))
   target=dir*min(abs(target),cap)
  }
  u.driveGoal=goal;u.targetSpeed=target
  const push=(u.v>0?max(3.6,(u.interceptor?11.4:10)-u.v*.145):8)*(dirt?.52:1)
  u.gas=target>u.v
  u.v+=clamp(target-u.v,-(u.v>0?grip*1.02:6)*dt,push*dt)
  const steer=dirt?1.05:1.9
  const turn=clamp(u.v*curve,-steer,steer)
  // A loaded SUV needs time to transfer weight across a fast reversal.
  // Keep low-speed parking and breaking away from a wall responsive.
  const reversingLock=!park&&u.v>13&&turn*u.rate<0&&abs(u.rate)>.12
  u.rate=damp(u.rate,turn,dirt?4.3:reversingLock?4.7:u.v>12?7.5:11,dt)
  advance(u,dt,grip)
 }
 function coast(u,dt,grip){
  u.gas=false
  u.v*=Math.exp(-1.25*dt);u.v-=clamp(u.v,-5.5*dt,5.5*dt)
  u.rate*=Math.exp(-1.7*dt)
  advance(u,dt,grip*.55)
 }
 function advance(u,dt,grip){
  const turned=u.rate*dt
  u.yaw+=turned
  // The mass keeps going where it was going. Tyres pull it round.
  const v=u.v*cos(turned)+u.side*sin(turned)
  let side=u.side*cos(turned)-u.v*sin(turned)
  const hold=clamp(side,-grip*dt,grip*dt)
  side-=hold
  u.v=v-min(abs(v),abs(side)*.55*dt)*Math.sign(v);u.side=side
  u.sliding=damp(u.sliding,min(1,abs(side)/2.6),9,dt)
  const f=sin(u.yaw),g=-cos(u.yaw)
  let x=u.x+(f*u.v-g*side)*dt,z=u.z+(g*u.v+f*side)*dt,deck=nextDeck(u,x,z)
  // Scrape along the bridge rail instead of hanging half the car over it.
  const held=deck&&rail(project,deck,u,x,z)
  if(held){
   x=held.x;z=held.z;deck=nextDeck(u,x,z)
   u.v*=1-min(.5,dt*1.6);u.side*=.5;u.impact=max(u.impact,abs(side))
  }
  const y=sampleHeight(x,z,deck)
  const rough=!deck&&loose(world.surface(x,z))
  if(y<.7||abs(y-u.y)>(rough?.28+hypot(x-u.x,z-u.z)*.41:1.1)||barrier(u,x,z)){
   u.impact=abs(u.v);u.v*=-.18;u.side=0;u.stuck+=.4;return
  }
  const from={x:u.x,z:u.z,y:u.y,deck:u.deck}
  if(!Number.isFinite(x+z+y+u.v+u.side+u.rate)){
   u.v=u.side=u.rate=u.curve=0;u.yaw=Number.isFinite(u.yaw)?u.yaw:0;u.plan=0;return
  }
  u.x=x;u.z=z;u.y=y;u.deck=deck
  if(open(world,x,z,y)||!bounce(u))return
  // Pushed out of one thing and into another, or swung a corner into a
  // wall while turning. Hold the last pose that fitted instead.
  const now=depth(world,u.x,u.z,u.yaw,u.y)
  if(now>.06&&depth(world,from.x,from.z,u.yaw-turned,from.y)<now-.01){
   Object.assign(u,from);u.yaw-=turned;u.rate*=-.2;u.v*=.4;u.side=0;u.stuck+=dt
  }
 }
 function bounce(u){
  const f=sin(u.yaw),g=-cos(u.yaw)
  let met=false
  for(const [d,w,r] of discs){
   const x=u.x+f*d-g*w,z=u.z+g*d+f*w,o=world.collide(x,z,r,u.y)
   if(!o.hit)continue
   met=true
   const vx=f*u.v-g*u.side,vz=g*u.v+f*u.side
   if(soft.has(o.hit.kind)){u.v=min(u.v,1.5)*.5;u.side*=.5;continue}
   const c=o.hit.ref,cv=c?.speed||0
   const wx=cv?sin(c.yaw)*cv:0,wz=cv?cos(c.yaw)*cv:0
   const closing=-((vx-wx)*o.nx+(vz-wz)*o.nz)
   // A long vehicle can want him metres away. Ease him out, never teleport.
   const px=o.x-x,pz=o.z-z,ease=min(1,.32/(hypot(px,pz)||1))
   u.x+=px*ease;u.z+=pz*ease
   if(closing<=0)continue
   u.impact=max(u.impact,closing)
   // Glancing blows scrape. Square ones take the car out of the chase.
   const back=closing*1.22,ax=vx+o.nx*back,az=vz+o.nz*back
   const scrub=1-min(.3,closing*.022)
   u.v=(ax*f+az*g)*scrub;u.side=(az*f-ax*g)*scrub
   u.rate+=clamp((o.nx*g-o.nz*f)*Math.sign(d||1)*closing*-.09,-2.4,2.4)
   u.damage+=max(0,closing-3.2)*(closing>9?9:5)
   if(closing>12.5||u.damage>=100)crash(u)
  }
  return met
 }
 function crash(u){
  if(u.wreck)return
  u.wreck=1e-6;u.smoke=1
  u.rate+=(u.id%2?1:-1)*min(3,1+abs(u.v)*.09)
 }
 // Where the bike touches this car, as an oriented box against a disc.
 function touch(u,x,z,r,y){
  const dx=x-u.x,dz=z-u.z
  if(abs(dx)>4||abs(dz)>4||abs(y-u.y)>2.1)return null
  const f=sin(u.yaw),g=-cos(u.yaw),a=dx*f+dz*g,b=dz*f-dx*g
  const ca=clamp(a,-HALF_LENGTH,HALF_LENGTH),cb=clamp(b,-HALF_WIDTH,HALF_WIDTH)
  let na=a-ca,nb=b-cb,d=hypot(na,nb),depth
  if(d>=r)return null
  if(d>1e-6){depth=r-d;na/=d;nb/=d}
  else{
   const ea=HALF_LENGTH-abs(a),eb=HALF_WIDTH-abs(b)
   if(ea<eb){na=Math.sign(a)||1;nb=0;depth=ea+r}else{na=0;nb=Math.sign(b)||1;depth=eb+r}
  }
  const vx=f*u.v-g*u.side-u.rate*ca*g,vz=g*u.v+f*u.side+u.rate*ca*f
  return {kind:'patrol',unit:u,nx:na*f-nb*g,nz:na*g+nb*f,depth,vx,vz,along:a,across:b}
 }
 return {fresh,drive,touch,crash,sweep}
}
