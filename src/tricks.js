import * as Roll from './wheelie.js'
// Wheel pitch is relative to the road. Angles and angular speeds are in
// radians, integrated on the same 120 Hz clock as the tires.
const {abs,min,max,PI,sin}=Math
const deg=PI/180
export const low=33*deg,high=46*deg,warning=53*deg,limit=67*deg
export const lifted=p=>!p.balance?.lost&&!p.air&&p.v>2&&p.wheel>=.39
export const balanced=p=>p.wheel>=low&&p.wheel<=high
export const cleanExit=twist=>twist>=2*PI&&twist%(2*PI)<24*deg
export function reset(p){
 p.wheel=p.wheelRate=p.liftTime=p.balanceTime=p.donut=p.spinTime=p.twist=p.spinDir=p.airLean=0
 p.setdown=null;p.spinExit=false;p.slide=null;p.balance=null;p.releaseLift=false
}

export function frontLift(p,dt,pull,gas,brake,pedal){
 p.setdown=null
 if(!pull)p.releaseLift=false
 if(p.air){
  p.balance=null
  // The flight model now owns pitch. Never award a wheelie for a jump.
  p.liftTime=p.balanceTime=p.wheelRate=0
  p.wheel*=Math.exp(-4.8*dt)
  if(p.wheel<.001)p.wheel=0
  return false
 }
 const canLift=p.v>2.7&&!brake&&!pedal&&!p.donut&&!p.releaseLift&&!p.balance?.lost
 if(!p.wheel){
  p.balance=null
  p.liftTime=p.balanceTime=p.wheelRate=0
  if(!pull||!canLift)return false
 }
 const angle=p.wheel
 if(!p.balance)p.balance=Roll.start(p)
 // Weight falls back past the pivot at high pitch. An uphill grade and
 // drive load move that point down. Steering and loose ground cost lift.
 const grade=max(-.25,min(.25,p.slope))
 const drive=max(-.42,min(.52,p.ax*.077))
 const loss=abs(p.lean)*1.6+p.rearTire.loose*.56
 const gravity=6.6*sin(angle-.99+grade*.55)
 const leverage=max(0,1-angle/.62)
 const lift=pull&&canLift?5.1+leverage*7.3+(gas?.7:0):0
 const drop=p.balance.lost?14:pedal?12:brake||p.v<=2.7?9:gas?0:.86
 const torque=lift+gravity+drive-loss-drop
 p.wheelRate=max(-2.65,min(1.48,p.wheelRate+(torque-5.6*p.wheelRate)*dt))
 p.wheel=max(0,angle+dt*p.wheelRate)
 if(p.wheel>=limit)return true
 if(p.wheel===0){
  const impact=-p.wheelRate
  const b=p.balance
  p.setdown={impact,seconds:b.both,lost:b.lost,side:b.side,clean:!b.lost&&abs(b.side)<.43&&b.both>=.6&&impact<1.19&&abs(p.lean)<.27&&p.v>2.7}
  p.balance=null
  p.wheelRate=p.balanceTime=0
 }else{
  if(lifted(p))Roll.reward(p.balance,balanced(p),dt)
  p.balanceTime=p.balance.both
  p.v-=dt*max(0,p.v-19)*.57
 }
 return false
}

// Score the arc travelled, never the rotation of a sliding frame. Entry
// needs the rear pedal and real slip. Pay only after a powered recovery.
export function slideExit(p,dt,turn,gas,brake,rear){
 if(p.air||p.wheel||p.donut>.02||p.v<6||brake){
  p.slide=null
  return 0
 }
 const slip=abs(p.slip)
 if(!p.slide&&rear&&p.lock>.45&&slip>.12&&p.v>8){
  p.slide={dir:-Math.sign(p.slip),angle:0,peak:0,time:0,exit:0}
 }
 const s=p.slide
 if(!s)return 0
 s.time+=dt
 if(!rear)s.exit+=dt
 if(s.time>2.1||s.exit>.85||p.slip*s.dir>.08){
  p.slide=null
  return 0
 }
 if(slip>.10){
  s.angle+=turn*s.dir
  s.peak=max(s.peak,slip)
 }
 if(!rear&&slip<.065&&p.skid<.18&&gas){
  p.slide=null
  if(s.angle>.135&&s.peak>.20)return 75+5*Math.floor(min(15,s.angle*18))
 }
 return 0
}

// Blend the normal tire solution into a powered circle. Keep the angular
// distance separate from the grip transition so coasting out earns no turns.
export function donut(p,bike,dt,dir,gas,brake,rear,shift,oldYaw){
 // A small rollback on a grade must not restart the clutch every step.
 const active=shift&&dir&&!brake&&p.v>-.08&&p.v<20&&!p.air&&!p.wheel
 if(active&&p.v<0)p.v=0
 p.spinExit=!active&&cleanExit(p.twist)&&!brake&&!p.air
 if(!p.donut||p.air||p.wheel||brake||p.v<0||active&&dir!==p.spinDir)p.spinTime=0
 p.spinTime=active?min(.7,p.spinTime+dt):max(0,p.spinTime-dt*.7/.32)
 const t=p.spinTime/.7
 p.donut=t*t*(3-2*t)
 if(!active){
  p.twist=0
  // Let the normal tire forces recover grip. Carry some rotation through
  // the first part of the exit, yielding immediately to countersteering.
  if(p.donut&&p.spinDir&&(!dir||dir===p.spinDir)){
   const turn=oldYaw+p.spinDir*dt*2.54
   p.yaw+=(turn-p.yaw)*p.donut
  }else p.spinDir=0
  return
 }
 if(dir!==p.spinDir){p.twist=0;p.spinDir=dir}
 const power=rear?-1:gas?1:0,blend=p.donut
 const rate=dir*(2.54+.32*power)
 p.v+=(6.9+power*2.25-p.v)*(1-Math.exp(-5.8*blend*dt))
 p.yaw+=(oldYaw+dt*rate-p.yaw)*blend
 p.lean+=(-dir*(.58+.08*power)-p.lean)*(1-Math.exp(-12*blend*dt))
 p.slip+=(-dir*(.52+.06*power)-p.slip)*(1-Math.exp(-24*blend*dt))
 p.slipRate*=1-blend
 p.twist+=abs(rate)*blend*dt
 p.rearTire.spin+=(22+power*6-p.rearTire.spin)*blend
 bike.tyreSlip+=(.95-bike.tyreSlip)*blend
 bike.load+=(.8+.18*power-bike.load)*blend
 bike.engineRPM+=(7170+power*680+370*sin(bike.clock*18)-bike.engineRPM)*blend
}
