import assert from 'node:assert/strict'
import {donut,reset,frontLift,balanced,lifted,cleanExit,limit} from './src/tricks.js'

function bike(start={}){
 const p={v:15,slope:0,lean:0,ax:0,rearTire:{loose:0},...start}
 reset(p)
 return p
}
function step(p,pull,pedal=false,gas=true){
 return frontLift(p,1/120,pull,gas,false,pedal)
}
const slow=bike({v:2.6})
for(let i=0;i<240;i++)assert(!step(slow,true))
assert.equal(slow.wheel,0)
for(const start of [{},{v:8,ax:6},{v:20,slope:.14},{v:12,slope:-.12},{v:30,lean:.22},{v:12,rearTire:{loose:.8}}]){
 const stuck=bike(start)
 let frames=0
 while(frames<480&&!step(stuck,true))frames++
 assert(stuck.wheel>=limit&&frames>100&&frames<320)
 const p=bike(start)
 let pull=true,up=0,green=0
 for(let i=0;i<1200;i++){
  // An ordinary cadence of changes, with no access to the next physics step.
  if(i%20===0)pull=p.wheel<.62
  assert(!step(p,pull))
  up=lifted(p)?up+1:0
  if(balanced(p))green++
 }
 assert(up>1080&&green>500)
 for(let i=0;i<400&&!p.setdown;i++)assert(!step(p,false))
 assert(p.setdown?.clean)
 console.log('Held to loop',((frames+1)/120).toFixed(2),'s, balanced',(green/120).toFixed(2),'s, clean landing')
}
const late=bike()
while(late.wheel<1.04)assert(!step(late,true))
for(let i=0;i<23;i++)assert(!step(late,false,true))
assert(late.wheelRate<0&&lifted(late))
for(let i=0;i<120&&!late.setdown;i++)assert(!step(late,false,true))
assert(late.setdown&&!late.setdown.clean)
const jump=bike()
for(let i=0;i<92;i++)step(jump,true)
jump.air=true
for(let i=0;i<120;i++)assert(!step(jump,true))
assert(!lifted(jump)&&jump.balanceTime===0&&!jump.setdown)
reset(jump)
assert(!jump.wheelRate&&!jump.wheel&&!jump.liftTime)
assert(!cleanExit(Math.PI)&&cleanExit(2*Math.PI+.2)&&!cleanExit(2*Math.PI+.6))


// Both steering directions enter progressively from a stop, even if the
// road solver produces a tiny rollback before the clutch bites.
for(const dir of [-1,1]){
 const p={yaw:0,lean:0,slip:0,slipRate:0,rearTire:{spin:0},v:0}
 const bike={tyreSlip:0,load:0,clock:0,engineRPM:1640}
 reset(p)
 const step=(shift=true,steer=dir,brake=false)=>donut(p,bike,1/120,steer,false,brake,false,shift,p.yaw)
 for(let i=1;i<=84;i++){
  if(i===4)p.v=-.001
  const before=p.donut
  step()
  assert(p.donut>before)
  if(i===1)assert(bike.engineRPM<1700&&p.rearTire.spin<1&&Math.abs(p.slip)<.01)
  if(i===42)assert(Math.abs(p.donut-.5)<.001)
 }
 assert(p.donut>.999&&p.yaw*dir>0&&bike.engineRPM>7000)
 for(let i=0;i<300&&p.twist<2*Math.PI;i++)step()
 const speed=p.v
 step(false,0)
 assert(p.spinExit&&p.donut>.95&&!p.twist)
 for(let i=0;i<40;i++)step(false,0)
 assert(!p.donut&&!p.spinExit&&p.v===speed)
 for(let i=0;i<90;i++)step()
 step(true,-dir)
 assert(p.twist<.001&&p.spinDir===-dir)
 step(true,dir,true)
 assert(!p.twist&&!p.donut)
 p.v=-2;step()
 assert(!p.donut)
}
console.log('Donut ramp, reverse lockout, direction changes and release passed')
