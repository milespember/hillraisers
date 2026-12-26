import assert from 'node:assert/strict'
import {thrust,brakingDistance,rearGrip} from './src/handling.js'
import {slideExit} from './src/tricks.js'
import {touchdown} from './src/flight.js'

for(let i=1;i<=5;i++){
 const peak=thrust(i,6100,0)
 assert(peak>thrust(i,2600,0)&&peak>thrust(i,8240,0))
 assert(peak>thrust(i,6100,.04)&&thrust(i,6100,.04)>thrust(i,6100,.11))
 if(i>1)assert(peak<thrust(i-1,6100,0))
}
assert.equal(thrust(5,9060,0),0)

function warning(mu,slope,tight=false){
 const tire={mu}
 return brakingDistance({frontTire:tire,rearTire:tire,slope,v:21},{tight,angle:1.55})
}
const flat=warning(1.395,0)
assert(warning(1.06,0)>flat&&warning(1.395,0,true)>flat)
assert(warning(1.395,-.16)>flat&&warning(1.395,.16)<flat)

const bike={v:15,slip:-.3,lock:.9,skid:0}
const step=1/120
for(let i=0;i<35;i++)rearGrip(bike,step,bike.v)
assert(rearGrip(bike,step,bike.v)<.35)
bike.lock=0
assert(rearGrip(bike,step,bike.v)<.45)
for(let i=0;i<60;i++)rearGrip(bike,step,bike.v)
assert(rearGrip(bike,step,bike.v)>.98)

function slide(arc,interrupt={},gas=true){
 const p={...bike,lock:.9}
 for(let i=0;i<40;i++)assert(!slideExit(p,step,arc/40,false,false,true))
 Object.assign(p,interrupt)
 slideExit(p,step,0,false,false,false)
 Object.assign(p,{slip:0,lock:0,air:false,wheel:0,donut:0,v:14})
 const score=slideExit(p,step,0,gas,false,false)
 assert(!slideExit(p,step,0,gas,false,false))
 return score
}
assert(slide(.24)>75&&slide(.24)<slide(.52))
assert(!slide(0)&&!slide(-.25)&&!slide(.25,{},false))
for(const stop of [{air:true},{wheel:.15},{donut:.65},{v:2}])assert(!slide(.35,stop))

const jump={pitch:.12,lean:0,wheel:0,airTime:.72,peak:1.2,trip:16,takeoff:2}
const touch=(grade,closing=7)=>touchdown(jump,grade,closing)
assert(touch(.12).clean&&touch(.12).bias===0&&touch(.12).loss===0)
assert(touch(.38).bias>0&&touch(-.14).bias<0)
assert(touch(.38).loss>0&&!touch(.38).failed&&touch(.38,13).failed)
console.log('Passed torque, braking cues, tire recovery, clean slides and touchdown tests.')

import {trunkHit} from './src/handling.js'
let contacts=0
for(const yaw of [0,Math.PI/2,2.4,-2.1]){
 for(const side of [-1,1]){
  const p={x:0,z:0,y:4,yaw,lean:0,pitch:0,dive:0,wheel:0}
  const trunk=(lat,along)=>[{x:lat*side*Math.cos(yaw)+along*Math.sin(yaw),z:lat*side*Math.sin(yaw)-along*Math.cos(yaw),y:4,r:.075}]
  assert(trunkHit(trunk(.52,.39),p,0,0,0))
  assert(!trunkHit(trunk(.72,.39),p,0,0,0))
  p.lean=-side*.67
  assert(trunkHit(trunk(1.06,0),p,0,0,0))
  assert(!trunkHit(trunk(1.7,0),p,0,0,0))
  // Check each possible phase of a high-speed pass by a thin trunk.
  for(let mm=0;mm<284;mm++){
   let hit=false
   for(let i=-4;i<=5;i++){
    const d=i*34/120+mm/1000
    if(trunkHit(trunk(1.05,0),p,d*Math.sin(yaw),-d*Math.cos(yaw),0)){hit=true;break}
   }
   assert(hit);contacts++
  }
 }
}
console.log('Passed',contacts,'thin trunk approaches with left and right lean.')
