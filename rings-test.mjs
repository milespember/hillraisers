import assert from 'node:assert/strict'
import {DONUT,GATE,briefings,rideRing,resetRing,ringEdge} from './src/rings.js'
assert.deepEqual(briefings.map(b=>b.name),['Donut zone','Checkpoint'])
const m={x:0,z:0,kind:GATE,gate:{dx:0,dz:-1,half:5}}
const p={x:0,z:-.1,v:5,wheel:0,spinDir:0,twist:0}
const step=(x0=0,z0=.1,disabled=false)=>rideRing(m,p,Math.hypot(p.x,p.z),1/120,disabled,x0,z0)
resetRing(m)
assert.equal(step(),'miss')
assert(m.missed&&!m.arrived)
p.z=-27
assert.equal(step(0,-26),undefined)
p.z=-15;step(0,-15.1)
p.z=.1
assert.equal(step(0,-.1),'miss')
assert.equal(m.misses,2)
p.wheel=.42;p.z=-.1
assert.equal(step(0,.1),'clear')
resetRing(m)
p.z=.1
assert.equal(step(0,-.1),'clear')
assert.equal(step(0,-.1),undefined)
resetRing(m)
p.z=-.1;p.air=true
assert.equal(step(),'miss')
p.air=false;p.deck={}
assert.equal(step(),undefined)
p.deck=null
assert.equal(step(0,.1,true),undefined)
p.x=6
assert.equal(step(6),undefined)
p.x=4
assert.equal(step(5.5),'clear') // at the actual crossing the rider is between posts
resetRing(m)
assert.equal(step(4,-.2),undefined)
p.z=-27
assert.equal(step(4,-26),'miss')
m.kind=DONUT;delete m.gate
resetRing(m)
Object.assign(p,{x:0,z:0,spinDir:1,twist:9})
step()
assert.equal(m.progress,0)
p.twist+=Math.PI;step()
assert.equal(m.progress,.5)
p.spinDir=-1;p.twist=.01;step()
assert(m.progress<.01)
p.z=ringEdge+.1
assert.equal(step(),'miss')
assert.equal(m.progress,0)
p.z=0;step();p.twist+=Math.PI;step()
p.air=true;step()
assert.equal(m.progress,0)
p.air=false;step()
p.twist+=2*Math.PI
assert.equal(step(),'clear')
console.log('Two-way gate crossing, misses, disabled states and full in-zone donuts passed')
