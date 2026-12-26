import assert from 'node:assert/strict'
import {meetRoute} from './src/meetRoute.js'

// A divided approach, a real turn, two unusable shortcuts and a junction
// just behind the rider. Coordinates use the same X, Z and yaw as the bike.
const node=(x,z)=>({x,z,links:[]})
function road(a,b,opts={}){
 const s={a,b,l:Math.hypot(b.x-a.x,b.z-a.z),yaw:Math.atan2(b.x-a.x,a.z-b.z),
  r:4,main:true,e:{},...opts}
 a.links.push(s);b.links.push(s)
 return s
}
const west=node(-100,0),east=node(90,0),north=node(90,-140),hill=node(90,-260)
const start={s:road(west,east),x:0,z:0}
const turn=road(east,north)
road(north,hill)
const near=node(-202,0),closed=node(201,0),tunnel=node(218,0)
road(west,near)
road(east,closed,{closed:true})
road(east,tunnel,{e:{tunnel:true}})
for(const n of [hill,near,closed,tunnel]){
 road(n,node(n.x-15,n.z-40))
 road(n,node(n.x+15,n.z+40))
}
const choices=new Map([[near,'Behind'],[hill,'Hill'],[closed,'Closed'],[tunnel,'Tunnel']])
const plan=(yaw,random=()=>0)=>meetRoute(start,yaw,n=>choices.get(n),random)
const ahead=plan(Math.PI/2)
assert.equal(ahead.name,'Hill')
assert.deepEqual(ahead.approach.path,[east,north,hill])
assert.equal(plan(-Math.PI/2).name,'Behind')
turn.closed=true
assert.equal(plan(Math.PI/2),undefined)
turn.closed=false
const beyond=node(90,-480)
road(hill,beyond);road(beyond,node(34,-480));road(beyond,node(99,-437))
choices.set(beyond,'Farther')
assert.equal(plan(Math.PI/2).name,'Hill')
let values=[.9,0]
assert.equal(plan(Math.PI/2,()=>values.shift()).name,'Farther')
console.log('Forward junctions, turns, closures, tunnels, reversal and route variety passed')

// A 100 m reverse edge still costs 310 m on every class of one-way road.
// Put a forward option on either side of the threshold to catch retuning.
for(const opts of [{fw:true},{bridge:true},{e:{cls:'motorway_link'}},{e:{cls:'residential'}}]){
 const a=node(0,0),b=node(100,0),c=node(200,0),d=node(409,0)
 const from={x:0,z:0,s:road(a,b)}
 road(c,b,{...opts,flow:1})
 const alternative=road(b,d)
 for(const n of [c,d]){
  road(n,node(n.x,-10))
  road(n,node(n.x,10))
 }
 const pick=()=>meetRoute(from,Math.PI/2,n=>n===c?'Reverse':'Forward',()=>0).name
 assert.equal(pick(),'Forward')
 alternative.l=311
 assert.equal(pick(),'Reverse')
}
