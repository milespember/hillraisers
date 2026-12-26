import assert from 'node:assert/strict'
import {crewOverlap,crewSolver,riderImpact} from './src/crewContact.js'
import {interceptPlanner} from './src/intercept.js'
import {pursuitCar} from './src/hunter.js'

const point=(x,z,yaw=0)=>({x,z,y:5,yaw,deck:null})
const body=(type,x,z,yaw=0,v=0)=>({...point(x,z,yaw),v,type,side:0,root:{visible:true}})
const env={
 world:{surface:()=>0,collide:()=>({hit:null}),within:()=>false},
 barrier:()=>false,nextDeck:()=>null,sampleHeight:()=>5,
 nearest:({x})=>({d:Math.abs(x)-4})
}
function pack(player,squad,barrier=env.barrier){
 return crewSolver({...env,player,squad,barrier,
  shiftCar:(u,x,z)=>{u.x+=x;u.z+=z;return true},
  hitPlayer:(...args)=>riderImpact(player,...args,()=>false)})
}
// Crossed handlebars, a broadside, a bike on the upper deck and an
// off-camera rider waiting for a free starting position.
for(const type of ['crew','atv']){
 const p=body('player',0,2.08,0,12),a=body(type,0,0)
 const solve=pack(p,[a])
 solve([])
 assert(!crewOverlap(p,a)&&p.v<12&&a.v>0)
 const car=body('cop',-1.5,0,Math.PI/2,10)
 p.z=20
 solve([car])
 assert(!crewOverlap(car,a)&&car.v>6&&car.v<10)
 const bridge={...car,x:a.x,z:a.z,y:a.y+5}
 assert(!crewOverlap(bridge,a))
 const down={...p,x:a.x,z:a.z,air:true,lift:2.4}
 assert(!pack(down,[a])([]))
 a.root.visible=false
 assert(!solve([{...car,x:a.x,z:a.z}]))
}
// Two riders brushing handlebars in parallel do not have sideways
// momentum just because they started in different lanes.
{
 const a=body('crew',0,0,0,14),b=body('crew',.85,0,0,14)
 a.side=2;b.side=-2;a.contactSide=b.contactSide=0
 const solve=pack(body('player',0,15),[a,b])
 solve([],1/120)
 assert(!crewOverlap(a,b))
 assert.equal(a.contactSide,0);assert.equal(b.contactSide,0)
}
// Converging lines recorded approaching Sacramento & Drumm at 20 fps.
// One glancing hit must not take the same impulse six times in a frame.
{
 const a=body('crew',1.05,-1.39,4.28,16.36),b=body('atv',0,0,4.66,12.33)
 const solve=pack(body('player',30,30),[a,b])
 for(let i=0;i<6;i++){
  for(const u of [a,b]){
   u.yaw+=(u===a?-.76:.39)/120
   u.x+=Math.sin(u.yaw)*u.v/120
   u.z-=Math.cos(u.yaw)*u.v/120
  }
  solve([],1/120)
  assert(!crewOverlap(a,b))
 }
 assert(a.v>12&&Math.abs(a.contactSide)>1)
}
// A pinned ATV has nowhere to go. Only the striking body should move.
{
 const p=body('player',0,2,0,14),a=body('atv',0,0)
 const solve=pack(p,[a],u=>u===a)
 solve([])
 assert(!crewOverlap(p,a)&&a.z===0&&p.v===0)
 const car=body('cop',0,3.7,0,15)
 p.z=30
 solve([car])
 assert(car.z>3.78&&car.v===0&&!crewOverlap(a,car))
}
// A crossing pack cannot slip through either side of a fixed roadblock.
for(const frame of [1/15,1/30,1/60,1/120]){
 const b=body('cop',0,0,Math.PI/2);b.job='roadblock'
 const a=body('crew',0,7,0,32),c=body('atv',0,11,0,38)
 const solve=pack(body('player',20,20),[a,c])
 for(let i=0;i<1/frame;i++)for(let j=0;j<Math.ceil(120*frame);j++){
  a.z-=a.v/120;c.z-=c.v/120
  solve([b])
  assert(a.z>=2.17&&c.z-a.z>=2.17)
 }
 assert.equal(b.z,0)
}

// A long road borders a park. Projecting the destination onto that road
// then crossing the grass should beat a long diagonal through the field.
const lane={main:true,dx:0,dz:-1,l:200,x:0,z:100,r:4,e:{cls:'street'}}
let wall=false,water=false
const park={...env,
 world:{...env.world,surface:(x,z)=>water&&x>8&&x<13?10:Math.abs(x)>4?3:0,
  collide:(x,z,r)=>({hit:wall&&Math.abs(x-10)<r&&Math.abs(z)<6+r})},
 patrol:{route:(u,q)=>[q]},nearbyRoads:()=>[lane],on:(s,t)=>point(0,100-t)
}
const nav=interceptPlanner(park)
const car=pursuitCar({...park,wet:()=>false,others:()=>[]})
const u=car.fresh(body('cop',0,65));u.slot=0
const p={...point(20,0),time:0,v:0}
const report=t=>nav.update(u,{...p,time:t},t)
report(0);report(.5)
assert.equal(u.cut,null)
report(.7)
// Carry speed on asphalt for at least 45 m, then turn in before
// drawing level with the rider to avoid a right-angle turn.
assert(u.cut.length>1&&u.cut[0].z>=0&&u.cut[0].z<=20)
const exit={...point(12,0,-Math.PI/2),v:9,time:1.2}
nav.update(u,exit,1.2)
assert(!u.cut,'intercept the road return')
assert(!nav.update(u,{...p,x:1,time:1.4},1.4))
assert(!nav.update(u,p,2),'stale sighting')
assert(!nav.update(u,{...p,deck:lane,time:2},2))
const near=car.fresh(body('cop',0,0,Math.PI/2));near.slot=0
assert.equal(nav.choose(near,p).length,1)
wall=true
assert(!Number.isFinite(nav.crossing(near,p)))
const around=nav.choose(near,p)
assert(around.length>1&&Math.abs(around[0].z)>15)
water=true
assert.equal(nav.choose(near,p),null)
wall=water=false
near.slot=1
assert.equal(nav.choose(near,{...p,v:8}),null,'retain road cover')
// Compare actual steering and speed on the same course, varying terrain.
function run(cls){
 const c=pursuitCar({...park,nearest:()=>({d:-50}),world:{...env.world,surface:()=>cls},wet:()=>false,others:()=>[]})
 const unit=c.fresh(body('cop',0,0))
 for(let i=0;i<720;i++)c.drive(unit,point(0,-400),36,1/120)
 const speed=unit.v
 unit.v=9;unit.plan=0
 for(let i=0;i<30;i++)c.drive(unit,point(20,unit.z-5),9,1/120)
 return {speed,turn:unit.yaw}
}
const road=run(0),grass=run(3),sand=run(5)
assert(road.speed>25&&grass.speed<=12&&sand.speed<=8&&grass.speed>sand.speed)
assert(road.turn>grass.turn&&grass.turn>0)
console.log('Pack contacts and pursuit routes passed',{road,grass,sand})
