import assert from 'node:assert/strict'
import {Wanted,thresholds,RESPONSE,WARNING} from './src/heat.js'
import {heatRate} from './src/pursuit.js'
const dt=1/120
const w=new Wanted()
const rate=(mph,s)=>heatRate({v:mph*.44704},0,s)
const fast=rate(78),cruise=rate(70)
function ride(seconds,rate=heatRate({v:0},0),range=Infinity){
 const visible=Number.isFinite(range)
 let escaped=false
 for(let i=0;i<Math.round(seconds/dt);i++){
  w.advance(dt,rate)
  if(!(i%12))w.observe(visible,range)
  if(w.track(dt,visible))escaped=true
 }
 return escaped
}
for(const [road,limit] of [[{},50],[{fw:true},80],[{e:{cls:'trunk'}},80],[{n:'Golden Gate Bridge'},80]]){
 assert(rate(limit,road)<0&&rate(limit+.01,road)>0)
 assert.equal(rate(0,road),rate(limit,road))
}
for(const mph of [0,40,50,80]){
 const s=rate(mph,{fw:mph>50})
 w.reset();ride(90,s);assert.equal(w.heat,0)
 w.add(35);ride(5,s)
 assert(Math.abs(w.heat-35)<1e-6,'Five full clean seconds')
 ride(5,s);assert(Math.abs(w.heat-27.75)<1e-6)
 w.add(1);ride(4,s);ride(.1,rate(62));const next=w.heat
 ride(4.9,s);assert.equal(w.heat,next,'New offense restarts cooldown')
 ride(22,s);assert.equal(w.heat,0)
}
assert(heatRate({v:0},1)>0&&heatRate({v:0},5)<0,'A single traffic jam has a finite penalty')

// The first patrol should still arrive early. Sustained, close high-speed
// evasion eventually reaches the top even without extra offences.
assert.equal(WARNING,32)
assert.deepEqual(thresholds,[0,40,62,74,87,100])
ride(28.6,cruise);assert(!w.active)
ride(.1,cruise);assert.equal(w.level,1)
const alert=w.heat
ride(30,fast)
assert(!w.engaged&&!w.searching&&w.heat===alert,'No free escape or speed tax before contact')
ride(20,0,12)
assert.equal(w.heat,alert,'No automatic escalation while pinned')
ride(54,fast,22);assert.equal(w.level,2)
ride(35,fast,22);assert.equal(w.level,3)
ride(60,fast,22);assert.equal(w.level,5)

// Open highways still allow progress. Distant sightings alone cannot end
// the pursuit. Closing the gap makes offences count again.
ride(1,fast,65);assert.equal(w.heat,100)
ride(5,fast,65);assert(w.heat>91&&w.heat<94&&w.level===4)
ride(40,fast,65);assert.equal(w.heat,RESPONSE)
assert(w.engaged&&!w.searching&&w.level===1)
ride(3,fast,20);assert(w.heat>RESPONSE+1)
const beforeTrick=w.heat
w.add(4)
assert.equal(w.heat,beforeTrick+2)
// A patrol that follows from far back can be escaped. A passing truck
// between it and the bike doesn't erase the lead.
w.reset();w.add(90);ride(1,fast,90)
assert(!w.engaged)
ride(2,fast,90);assert(w.engaged&&w.cooling)
const gap=w.heat
ride(.5,fast);ride(.5,fast,90)
assert(w.cooling&&w.heat<gap-1.4)
for(const level of [1,2,3,4,5]){
 const delay=1.25+level*.15
 w.reset();w.add(thresholds[level])
 ride(1,0,25);ride(delay-.1)
 assert(!w.searching,'Brief gaps should not start a search')
 ride(.2)
 assert.equal(w.level,level);assert(w.searching)
 const n=w.duration,peak=w.peak
 assert.equal(n,6+level)
 ride(3)
 assert(w.heat<peak&&w.heat>20&&w.searching)
 const held=w.hiddenTime,left=w.heat
 w.add(4);ride(.5)
 assert.equal(w.hiddenTime,held)
 ride(.3,0,35)
 assert(w.searching&&w.hiddenTime===held&&w.heat===left,'A glimpse only pauses the clock')
 ride(.2)
 assert(w.hiddenTime>held)
 const earned=w.heat
 ride(.7,0,35)
 assert(!w.searching&&!w.hiddenTime&&w.engaged)
 assert.equal(w.heat,Math.max(RESPONSE,earned),'Recontact respects earned cooling')
 assert(w.level<level||level===1)
 // The new, lower response must give the correct search clock and reward.
 const current=w.level
 const total=w.duration+1.25+current*.15
 assert.equal(ride(total-.05),false)
 const before=w.heat
 assert.equal(ride(.1),true)
 assert(Math.abs(w.heat-before)<.45,'No sudden drop at the getaway')
 assert.equal(w.heat,[0,14,17,20,23,26][current])
 assert(!w.active&&!w.engaged)
 ride(24)
 assert.equal(w.heat,0)
}
for(const hz of [30,60,120]){
 w.reset();w.startGetaway()
 let t=0
 for(;t<15;t+=1/hz){
  w.advance(1/hz,fast)
  if(w.track(1/hz,false))break
 }
 assert(Math.abs(t-13)<.08&&w.heat===26&&!w.active,'Max heat escapes in 13 seconds')
}
// Only observed time earns Getaway backup. Losing sight pauses it and
// clearing the chase removes the entire bonus, including on a new ride.
w.reset();w.add(100);ride(30,fast,22);assert.equal(w.backup,0)
w.startGetaway();ride(18,0,90)
assert(!w.canReinforce&&w.backup===0&&w.cooling)
ride(1,0,20);assert(w.canReinforce)
ride(.2,0);assert(!w.canReinforce&&!w.searching)
ride(2,0);assert(w.searching&&!w.canReinforce)
w.startGetaway()
ride(5.9,0,12);assert.equal(w.backup,0)
ride(3,0);assert(w.searching&&w.backup===0)
ride(.2,0,12);assert.equal(w.backup,1)
ride(8.8,0,12);assert.equal(w.backup,1)
ride(.2,0,12);assert.equal(w.backup,2)
ride(180,0,12);assert.equal(w.backup,2)
assert(ride(15));assert.equal(w.backup,0)
// Near contact must immediately resume boxing, even late in a search.
w.startGetaway();ride(11)
assert(w.searching&&w.heat<RESPONSE)
assert(w.observe(true,12))
w.advance(dt,0)
assert(!w.searching&&w.heat===RESPONSE&&w.level===1)
// The fifth sprint is a new full response, even while hiding at lower heat.
for(const existing of [0,1,5]){
 w.reset()
 if(existing){
  w.add(thresholds[existing]);ride(1,0,28);ride(6)
  assert(w.searching&&w.hiddenTime>0)
 }
 w.startGetaway();w.advance(dt,0)
 assert.equal(w.level,5)
 assert(w.engaged&&!w.searching&&!w.unseen&&!w.hiddenTime)
 assert.equal(w.duration,11)
}
console.log('Heat pacing, highway leads, interrupted searches, contact, final getaway and cooldown passed')
