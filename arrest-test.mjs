import assert from 'node:assert/strict'
import {Arrest} from './src/arrest.js'
import {canDetain} from './src/pursuit.js'

const rider={x:0,y:0,z:0,yaw:0,v:0,air:false}
const unit={...rider,z:5,seen:true}
assert(canDetain(unit,rider))
for(const change of [{seen:false},{v:7},{z:8.6},{y:3}])
 assert(!canDetain({...unit,...change},rider))
for(const change of [{air:true},{v:5},{v:-5}])
 assert(!canDetain(unit,{...rider,...change}))

// The speedometer reads zero after a fall. A sliding motorcycle is
// still moving. A patrol shuffling in its box can keep an existing hold.
assert(!canDetain(unit,rider,{x:0,z:8}))
assert(!canDetain({...unit,v:6},rider))
assert(canDetain({...unit,v:6},rider,null,true))
for(const change of [{v:13},{seen:false},{z:9},{y:4}])
 assert(!canDetain({...unit,...change},rider,null,true))
assert(!canDetain(unit,{...rider,v:5},null,true))
// Matching a moving bike can start an arrest, but an oncoming car, a
// drive-by or a fast slide cannot. A small buffer avoids cycling at 18.
const rolling=mph=>({...rider,v:mph*.44704})
const escort={...unit,v:16*.44704}
assert(canDetain(escort,rolling(16)))
assert(!canDetain({...escort,yaw:Math.PI},rolling(16)))
assert(!canDetain(escort,rolling(19)))
assert(canDetain(escort,rolling(19),null,true))
assert(!canDetain(escort,rolling(20),null,true))
assert(!canDetain(escort,rolling(16),{x:0,z:-7},true))
for(const hz of [30,60,120]){
 const a=new Arrest()
 const step=(s,contact)=>{for(let i=0;i<Math.round(s*hz);i++)a.step(1/hz,contact,contact)}
 a.step(1/hz,false,true)
 assert.equal(a.phase,'warning')
 step(.4,true)
 assert.equal(a.phase,'arrest')
 assert(a.progress<1e-8)
 step(1.4,true)
 assert.equal(a.phase,'urgent')
 const danger=a.progress
 for(let i=0;i<hz;i++)a.step(1/hz,false,false,true)
 assert(a.paused&&a.progress===danger&&a.phase==='urgent')
 step(.1,false)
 assert.equal(a.progress,danger)
 step(.4,false)
 assert.equal(a.phase,'release')
 assert(a.progress<danger&&a.progress>0)
 const partial=a.progress
 step(.1,true)
 assert(Math.abs(a.progress-partial-.1/2.6)<1e-8)
 step(3,false)
 assert.equal(a.progress,0)
 const untilCaught=3*hz
 for(let i=1;i<untilCaught;i++)a.step(1/hz,true,true)
 assert(a.progress<1)
 a.step(1/hz,true,true)
 assert.equal(a.progress,1)
 a.reset()
 assert.equal(a.phase,'')
 assert.equal(a.progress,0)
}
console.log('Arrest eligibility, warning, release, renewed contact and timing passed')
