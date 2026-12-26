// Shared driving decisions. Distances in m, speeds in m/s, times in s.
import {abs,clamp,cos,max,min,sin,sqrt,wrap,angle,dist} from './maths.js'

// A small speed error should cause a lift, not repeated jabs at the brakes.
// Safety limits, slow manoeuvres and blocked exits always take precedence.
export function riderDrive(a,target,canRoll,push,braking,gain=7){
 const delta=target-a.v
 a.targetSpeed=target
 a.rolling=canRoll&&a.v>8&&delta>-.95&&delta<(a.rolling?1.2:.15)
 if(a.rolling)return -.42-.027*a.v
 return clamp(delta*gain,-braking,push)
}

// Stay on the chosen side long enough to pass. Only request extra width on
// an open straight. The local sweep still vetoes unsafe paths each tick.
export function passingLane(a,base,room,yaw,others,dt){
 const r=a.race
 if(room<2.25||r.left<36||a.v<7||abs(wrap(yaw-a.yaw))>.24||a.frontHit){
  r.pass=null
  return base
 }
 if(r.pass){
  r.pass.left-=dt
  if(r.pass.left>0)return clamp(r.pass.lane,-room,room)
  r.pass=null
 }
 const fx=sin(yaw),fz=-cos(yaw)
 let closest=19,choice=base
 for(const b of others){
  if(b===a||b.root&&!b.root.visible||abs(b.y-a.y)>2||cos(b.yaw-yaw)<.88||a.v-b.v<1.25)continue
  const x=b.x-a.x,z=b.z-a.z,along=x*fx+z*fz,across=z*fx-x*fz
  if(along<4||along>=closest||abs(across)>1.85)continue
  const center=r.lane+across
  const left=center-2.45,right=center+2.45
  if(left< -room&&right>room)continue
  closest=along
  choice=left< -room?right:right>room?left:abs(left-base)<abs(right-base)?left:right
 }
 if(choice!==base)r.pass={lane:choice,left:1.05}
 return choice
}

// Skip small direction changes at tile and intersection seams. Keep braking
// distance to the actual bend, even when looking through a short link.
export function patrolLine(u,path,limit){
 let speed=limit,goal=path[0],length=dist(u,goal)
 if(u.cut&&path.length===1)speed=min(speed,13+max(0,length-8)*.38)
 const look=min(19,6+max(0,u.v)*.44)
 let through=!u.cut&&!u.offroad
 for(let i=1;i<path.length&&length<85;i++){
  const from=i===1?u:path[i-2],here=path[i]
  const bend=abs(wrap(angle(here,path[i])-angle(from,here)))
  through=through&&length<look&&bend<.28&&abs(wrap(angle(u,path[i])-u.yaw))<.38
  if(through)goal=path[i]
  const apex=clamp((u.clear?17:10.2)/max(.2,bend),u.clear?11:6.5,limit)
  speed=min(speed,sqrt(apex*apex+17*max(0,length-4)))
  length+=dist(here,path[i])
 }
 return {goal,speed}
}

// Primary follows the last reported road. Backup covers a longer intercept.
// Only the outermost unit at high heat commits to an alternate exit.
export function pursuitLead(report,now,range,slot,count,level,seen){
 const age=clamp(now-report.time,0,.8)
 const cover=range>45&&slot>0&&level>=2
 const fork=cover&&level>=4&&count>=3&&slot===count-1
 const horizon=cover?2.2+.23*level:seen?clamp(range/24,.55,1.95):1.55
 return {metres:clamp(report.v*(horizon+age),0,cover?105:72),branch:fork?1:0}
}

// A rear attack aims down the lane that was visible when it was called.
export function ramTarget(u){
 const p=u.line,f=sin(p.yaw),g=-cos(p.yaw)
 const d=max(0,(u.x-p.x)*f+(u.z-p.z)*g)+max(6,u.v*.38)
 return {x:p.x+d*f,z:p.z+d*g,yaw:p.yaw,deck:p.deck}
}
