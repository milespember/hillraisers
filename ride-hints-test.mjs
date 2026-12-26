import assert from 'node:assert/strict'
import {rideHints} from './src/rideHints.js'
const db=new Map()
const profile=()=>rideHints((k,v)=>db.get(k)??v,(k,v)=>db.set(k,v))
const a=profile()
const cross={x:0,z:0,links:[]}
const road={main:true,a:{x:0,z:80,links:[]},b:cross,yaw:0,l:80}
const exit={main:true,a:cross,b:{x:80,z:0,links:[]},yaw:Math.PI/2,l:80}
cross.links=[road,exit]
const straight={straight:true,boostReady:true},steering={steering:true,road}
const fast={x:0,z:50,yaw:0,slip:0,v:23,lean:0,lookAhead:0}
const turn={x:0,z:6,yaw:.21,slip:0,v:13,lean:.32,lookAhead:.06}
const check=(t,expected,bike=fast,context=straight)=>assert.equal(a.hint(t,bike,context),expected,'at '+t)
a.reset(true)
check(.6,null)
check(.8,'wheelie')
check(.9,'wheelie')
check(2,'wheelie',{...fast,lean:.2},{...straight,steering:true})
check(3.8,null,fast,{busy:true}) // three seconds shown
check(17,null)
check(17.5,'wheelie')
check(22.4,'wheelie')
check(22.6,null)
check(24.2,'boost')
check(27.2,null,fast,{busy:true})
check(37,null)
check(37.5,'boost')
check(42.4,'boost')
check(42.6,null)
check(43,null,fast,steering)
check(44,null,{...turn,z:50},steering)
check(44.5,null,{...turn,yaw:-.21,lookAhead:-.06},steering)
check(45,null,{...turn,yaw:.04},steering)
check(45.2,'slide',turn,steering)
check(46,null)
check(47,null,fast,steering)
check(47.5,'slide',turn,steering)
check(48,null,{...turn,v:4},steering)
check(51,null,{...turn,v:4},steering)
assert(profile().available('wheelie'))
a.observe({wheel:.5},false)
a.observe({slide:{}},true)
a.observe({twist:Math.PI*2},false)
const b=profile()
for(const move of ['wheelie','slide','donut','boost'])assert(b.known.has(move))
b.reset(true)
for(let time=1;time<61;time++)assert.equal(b.hint(time,fast,straight),null)
console.log('Visible time, opening priority, corner-only slides and learned actions passed')
