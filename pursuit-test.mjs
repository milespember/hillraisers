import assert from 'node:assert/strict'
import {pursuitCar} from './src/hunter.js'
import {heatRate,canDetain,screens,patrolDriving} from './src/pursuit.js'

const p={x:0,y:5,z:0,yaw:0,v:0}
const a={...p,z:6,seen:true}
assert(heatRate(p,0)<0&&heatRate(p,1)>0&&heatRate({...p,v:22},0)<0&&heatRate({...p,v:26},0)>0)
assert(canDetain(a,p))
for(const change of [{v:19},{seen:false},{z:9},{y:10},{v:-5}])assert(!canDetain({...a,...change},p))
for(const change of [{v:6},{v:-6},{air:true}])assert(!canDetain(a,{...p,...change}))
assert(!canDetain({...a,v:3},{...p,v:-3}))
const bus={x:0,z:3,y:5,len:12,wide:2.4,yaw:Math.PI/2}
assert(screens(a,p,[bus]))
assert(!screens(a,p,[{...bus,x:8}]))
assert(!screens(a,p,[{...bus,y:12}]))

// A synthetic T junction isolated from the production graph.
const node=(x,z)=>({x,z,links:[]})
const from=node(0,100),cross=node(0,0),north=node(0,-80),east=node(80,0)
function road(a,b){
 const l=Math.hypot(a.x-b.x,a.z-b.z),dx=(b.x-a.x)/l,dz=(b.z-a.z)/l
 const s={a,b,x:a.x,z:a.z,l,dx,dz,yaw:Math.atan2(dx,-dz),r:5,main:true,e:{cls:'primary'},flow:1}
 a.links.push(s);b.links.push(s);return s
}
const entry=road(from,cross),straight=road(cross,north),side=road(cross,east)
const on=(s,d,u=0)=>({x:s.x+s.dx*d-s.dz*u,z:s.z+s.dz*d+s.dx*u,y:5,yaw:s.yaw,v:0})
const nearest=p=>({s:p.x>Math.abs(p.z)?side:p.z>0?entry:straight,d:-5})
let blocked=false,rain=false
const world={surface:()=>0,collide(x,z,r){return {hit:blocked&&Math.abs(z-45)<r+1?{kind:'walker'}:null}}}
const cops=[]
const sim=patrolDriving({nearest,on,world,wet:()=>rain,nextDeck:()=>null,sampleHeight:()=>5,barrier:()=>false,
 cops,returning:[],player:{x:900,y:5,z:10}})
const report=on(entry,85)
assert.equal(sim.project(report,35).z,-20)
assert.equal(sim.project(report,35,1).x,20)
side.closed=true
assert.equal(sim.project(report,35,1).z,-20)
side.closed=false
const motor=pursuitCar({nearest,world,wet:()=>rain,nextDeck:()=>null,sampleHeight:()=>5,barrier:()=>false,others:()=>[]})
const car=()=>motor.fresh({...on(entry,10),v:18,slot:0})
const unit=car()
cops.push(unit)
assert(motor.touch(unit,0,90,.35,5))
assert(!motor.touch(unit,0,90,.35,10))
assert(!motor.touch(unit,2,90,.35,5))
// The driver now takes its stopping speed from the pursuit director.
const tick=(a,goal)=>{
 const left=Math.hypot(a.x-goal.x,a.z-goal.z)-4.6
 motor.drive(a,goal,Math.min(24,Math.sqrt(Math.max(0,2*(rain?7:9)*left))),1/120,{park:left<2})
}
blocked=true
for(let i=0;i<600;i++){
 tick(unit,report)
 assert(unit.z>=48.5,'crossed a blocked lane')
}
blocked=false
for(let i=0;i<1500;i++)tick(unit,report)
assert(unit.z<22&&unit.z>18&&unit.v<.1,'should resume and stop short of bike')
// In rain the patrol starts braking earlier on the same approach.
function approach(wet){
 rain=wet
 const driver=car()
 for(let i=0;i<900&&driver.z>38;i++)tick(driver,report)
 assert(driver.z<=38)
 return driver.v
}
assert(approach(true)<approach(false))
const turning=car(),goal=on(side,50)
let near=Infinity
for(let i=0;i<2400;i++){
 const {x,z,v}=turning
 tick(turning,goal)
 assert(Math.hypot(turning.x-x,turning.z-z)<.21,'jump in position')
 // Dry grip is 10.6 m/s², with 2% extra under braking plus tyre scrub.
 assert(Math.abs(turning.rate*turning.v)<=10.6)
 assert(Math.abs(turning.v-v)*120<11,'jump in speed')
 if(Math.hypot(x,z)<9)assert(v<12,'must slow before intersection')
 near=Math.min(near,Math.hypot(turning.x-goal.x,turning.z-goal.z))
}
console.log('Turn and stop',turning.x,turning.z,near)
assert(near>3.3&&near<6)
console.log('Passed heat, arrest, bus occlusion, branching, collision, queue recovery and turning')
