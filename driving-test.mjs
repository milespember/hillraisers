import assert from 'node:assert/strict'
import {riderDrive,passingLane,patrolLine,pursuitLead,ramTarget} from './src/driving.js'
import {pursuitCar} from './src/hunter.js'

const bike={x:0,y:5,z:0,yaw:0,v:24,race:{left:110,lane:1}}
const throttle=(speed,clear=true)=>riderDrive(bike,speed,clear,6,18)
assert.equal(throttle(30),6)
assert(throttle(23.9)>-1.2&&bike.rolling)
assert(throttle(24.8)<0&&bike.rolling)
assert.equal(throttle(10,false),-18)
assert(!bike.rolling)
const slower={...bike,z:-12,v:19}
const pass=room=>passingLane(bike,1,room,0,[slower],.1)
const lane=pass(3.5)
assert(Math.abs(lane-1)>2.4&&Math.abs(lane)<=3.5)
slower.x=Math.sign(lane-1)*1.6
for(let i=0;i<9;i++)assert.equal(pass(3.5),lane)
assert.equal(pass(1.5),1)
assert.equal(bike.race.pass,null)
bike.frontHit=true
assert.equal(pass(3.5),1)

const report={time:0,v:24}
const prediction=(slot,level)=>pursuitLead(report,.2,80,slot,4,level,true)
assert(prediction(1,4).metres>prediction(0,4).metres)
assert(prediction(1,4).metres>prediction(1,2).metres)
assert.equal(prediction(3,3).branch,0)
assert.equal(prediction(3,4).branch,1)
assert.equal(prediction(2,4).branch,0)
assert.equal(pursuitLead(report,.2,22,3,4,5,true).branch,0)

const motor=pursuitCar({world:{surface:()=>0,collide:()=>({hit:null})},nearest:()=>({d:-5}),
 nextDeck:()=>null,sampleHeight:()=>5,barrier:()=>false,wet:()=>false,others:()=>[]})
const car=v=>motor.fresh({x:0,y:5,z:0,yaw:0,v,slot:0})
const suv=car(24),junction={x:0,z:-8},gentle={x:2,z:-40},sharp={x:25,z:-8}
assert.deepEqual(patrolLine(suv,[junction,gentle],37),{goal:gentle,speed:37})
const corner=patrolLine(suv,[junction,sharp],37)
assert.equal(corner.goal,junction)
assert(corner.speed<12)
suv.line={x:0,z:-9,yaw:0,v:24}
suv.x=1
assert.equal(ramTarget(suv).x,0)
suv.z=-35
assert(ramTarget(suv).z<suv.z)
const rush=car(20)
for(let i=0;i<480;i++)motor.drive(rush,{x:0,z:-250},37,1/120)
assert(-rush.z>4*26.83&&rush.v<=37)
function reverseSteering(v){
 const u=car(v)
 u.rate=.45
 motor.drive(u,{x:-14,z:-10},v,1/30)
 return u.rate
}
assert(reverseSteering(24)>reverseSteering(9))
console.log('Crew and pursuit checks passed. Four seconds from 20 m/s:',-rush.z,'m')
