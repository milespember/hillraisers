// Longitudinal force per unit mass in m/s², sampled at the rear wheel.
// Short lower gears are limited by clutch engagement and weight transfer.
const peak=[0,9.1,8.05,6.87,5.51,3.88]
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function thrust(gear,rpm,shiftLeft){
 const torque=.80+.20*smooth((rpm-1800)/4100)-.16*smooth((rpm-6760)/1800)
 // Roll out of the ignition cut as the clutch takes up the next ratio.
 const bite=.12+.88*smooth(1-shiftLeft/.105)
 const limiter=gear===5?1-smooth((rpm-8250)/750):1
 return peak[gear]*torque*bite*limiter
}

// Apply steering through roll inertia. Light bar inputs stay precise at
// speed, with quicker roll reversals and a tighter lock at city speeds.
export function steering(turn,speed){
 const response=.76-.18*smooth((speed-9)/17)
 return turn*(response+(1-response)*Math.abs(turn))
}
export function roll(p,dt,speed,dir,steer,grip,g,deflect){
 const fast=smooth((speed-9)/17)
 const change=dir*p.lean>0
 const rate=(dir?14.6-3.6*fast:15.4)+(change?2:0)+Math.max(0,8-speed)*.7
 const lock=Math.atan(speed*speed/(3.5*g))
 const limit=Math.atan(Math.max(.19,grip*.96-p.bank*Math.sign(steer)*.82))
 const single=smooth(((p.wheel||0)-.075)/.32)
 // While the front is up, leaning the chassis is what steers the
 // rear tyre. Short balancing taps shouldn't jerk the bike off line.
 const aim=-deflect*(1-.7*single)-steer*Math.min(lock,limit)*(1-.94*single)
           -single*(p.balance?.side||0)*(p.balance?.lost?.135:.275)
 const maxRate=4.4-1.2*fast
 const torque=(aim-p.lean)*rate*rate-1.82*rate*p.rollRate
 p.rollRate=Math.max(-maxRate,Math.min(maxRate,p.rollRate+torque*dt))
 p.lean+=p.rollRate*dt
}

// A locked tire scrubs sideways until the contact patch rolls again.
// Rebuild grip over distance so releasing X doesn't snap the bike straight.
export function rearGrip(p,dt,speed){
 const target=p.lock*smooth((speed-3)/5)
 const rate=target>p.skid?17:Math.min(12,4+speed*.32)
 p.skid+=(target-p.skid)*(1-Math.exp(-rate*dt))
 return 1-.80*p.skid
}

// Predict a usable corner speed from bend radius and available grip.
// Leave room to ease the brake off before rolling into the turn.
export function brakingDistance(p,bend){
 const grip=Math.min(p.frontTire.mu,p.rearTire.mu)||1
 const radius=bend.radius??(bend.tight?4:Math.min(19,Math.max(6,16/Math.abs(bend.angle)-2)))
 const limit=Math.sqrt(9.81*grip*.81*radius)
 if(p.v<=limit)return 0
 const decel=Math.max(3,Math.min(8.3,6.4*grip)+9.81*Math.sin(p.slope))
 return (p.v*p.v-limit*limit)/(2*decel)+p.v*.73+Math.min(radius,20)*.55
}

// Viewed from above, the seat, torso, helmet and hand guards are capsules.
// The smallest contact diameter exceeds a full 120 Hz step at top speed.
const outline=new Float64Array(16)
const parts=[[0,1,.24],[1,2,.22],[2,3,.17],[4,5,.095],[4,6,.085],[5,7,.085]]
export function trunkHit(trees,p,x,z,steer){
 const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw)
 const cs=Math.cos(p.lean),sn=Math.sin(p.lean)
 const pitch=p.pitch+p.dive+p.wheel,cp=Math.cos(pitch),sp=Math.sin(pitch)
 function mark(i,side,height,forward){
  const right=side*cs-height*sn,along=forward*cp-(height*cs+side*sn)*sp
  outline[2*i]=fx*along-fz*right
  outline[2*i+1]=fz*along+fx*right
 }
 mark(0,0,.38,0);mark(1,0,.96,-.04);mark(2,0,1.37,.025);mark(3,0,1.61,.09)
 for(let i=0;i<2;i++){
  const side=i?1:-1
  mark(4+i,.42*side*Math.cos(steer),1.21,.39+.42*side*Math.sin(steer))
  mark(6+i,.35*side,1.20,.082)
 }
 for(const tree of trees){
  if(tree.y>p.y+2)continue
  for(const [a,b,r] of parts){
   const ax=x+outline[a*2]-tree.x,az=z+outline[a*2+1]-tree.z
   const dx=outline[b*2]-outline[a*2],dz=outline[b*2+1]-outline[a*2+1]
   const u=Math.max(0,Math.min(1,-(ax*dx+az*dz)/(dx*dx+dz*dz||1)))
   const vx=ax+u*dx,vz=az+u*dz,rr=tree.r+r
   if(vx*vx+vz*vz>=rr*rr)continue
   const d=Math.hypot(vx,vz),nx=d?vx/d:-fx,nz=d?vz/d:-fz
   // Allow backing away from a glancing contact, even while the rider
   // straightens back up. A stationary start still tests the full outline.
   if((x-p.x)*nx+(z-p.z)*nz>0)continue
   return {kind:'tree',nx,nz,dx:nx*(rr-d),dz:nz*(rr-d)}
  }
 }
 return null
}
