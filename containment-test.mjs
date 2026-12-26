import assert from 'node:assert/strict'
import {patrolContact,resolvePatrols} from './src/patrolContact.js'
import {assignStations} from './src/containment.js'
import {createPolice} from './src/police.js'
import {Arrest} from './src/arrest.js'
import {Wanted} from './src/heat.js'
import {G,player} from './src/game.js'

const car=(x,z,yaw=0,v=0)=>({x,z,yaw,v,y:5,rate:0,side:0,impact:0})
function move(a,x,z){a.x+=x;a.z+=z;return true}
const separate=(a,b)=>assert(!patrolContact(a,b),'intersecting patrols')
{
 const a=car(0,0,0,16),b=car(0,-5,0,4)
 resolvePatrols([a,b],move)
 separate(a,b)
 assert(Math.abs(a.v+b.v-20)<1e-8&&a.v<b.v)
 assert.equal(a.rate,0)
 const crossing=car(2,.9,Math.PI/2,-6)
 resolvePatrols([a,crossing],move)
 separate(a,crossing)
 assert(Math.abs(crossing.rate)>0)
 const bridge={...a,y:12}
 separate(a,bridge)
 const roadblock={...car(0,0,1.5),job:'roadblock'},copy={...roadblock}
 const wreck={...car(0,2),wreck:1}
 resolvePatrols([roadblock,wreck],move)
 separate(roadblock,wreck)
 assert.deepEqual(roadblock,copy)
 const wall=car(0,0),other=car(1,0)
 resolvePatrols([wall,other],(u,x,z)=>u!==wall&&move(u,x,z))
 separate(wall,other)
 assert.equal(wall.x,0)
}
{
 const p=car(0,0),units=[car(-3,2),car(3,1),car(0,-6),car(0,6)]
 assignStations(units,p,true,()=>true)
 assert.deepEqual(units.map(u=>u.station.name),['left','right','front','rear'])
 assignStations(units,p,true,()=>false)
 assert(units.every(u=>!u.station.l))
 assert.equal(new Set(units.map(u=>u.station.a)).size,4)
}
// Run the actual pursuit controller on an unobstructed street. Use independent
// dimensions for assertions, smaller than the padded contact envelope.
function run(speed,wet,width,pattern){
 const dt=1/120,cops=[],wanted=new Wanted(),arrest=new Arrest(),noop=()=>{}
 Object.assign(player,car(0,0,0,speed),{air:false,deck:null,shove:0})
 Object.assign(G,{elapsed:0,weather:wet?2:0,blocks:{approach:()=>true},rideLog:{mark:noop},collisionTime:0,crashTimer:0})
 const police=createPolice({world:{surface:()=>0,collide:(x,z)=>({x,z,hit:null}),height:()=>5,within:()=>false},
  ctx:{},flares:{hide:noop},empty:[],cops,returning:[],squad:[],wanted,arrest,showActor:noop,
  nearest:({x})=>({d:Math.abs(x)-width,s:{r:width}}),heightOf:()=>5,sampleHeight:()=>5,nextDeck:()=>null,
  barrier:()=>false,air:{leave:noop,step:noop,sees:()=>false},tone:noop,screech:noop,events:{knock:noop},
  patrol:{project:q=>q,route:(_,q)=>[q]},inCamera:()=>true,put:noop,district:noop,fmt:noop,panel:noop})
 G.scanner=G.instruments={reset:noop};police.reset();wanted.add(90);wanted.advance(dt,0)
 for(const [x,z,v] of pattern){
  const u=police.car.fresh(car(x,z,speed||z>0?0:Math.PI,v+speed))
  cops.push(Object.assign(u,{id:cops.length,slot:cops.length,age:4,rest:1,t:0,job:'tail',type:'cop',seen:true,path:[],repath:0}))
 }
 for(let i=0;i<120*5&&arrest.progress<1;i++){
  G.elapsed+=dt;player.z-=speed*dt;police.step(dt)
  if(i===0&&speed===8){
   assert(cops.every(u=>u.job==='box'&&u.station),'delayed box at 8 m/s')
   assert.equal(new Set(cops.map(u=>u.station.name)).size,4)
  }
  for(const [i,a] of cops.entries()){
   assert(Number.isFinite(a.x+a.z+a.yaw+a.v))
   for(const b of cops.slice(i+1)){
    const clear=[a.yaw,b.yaw,a.yaw+Math.PI/2,b.yaw+Math.PI/2].some(axis=>{
     const span=u=>2.575*Math.abs(Math.cos(u.yaw-axis))+1.02*Math.abs(Math.sin(u.yaw-axis))
     return Math.abs((b.x-a.x)*Math.sin(axis)-(b.z-a.z)*Math.cos(axis))>=span(a)+span(b)
    })
    assert(clear,'body overlap at '+G.elapsed)
   }
  }
 }
 console.log({speed,wet,width,arrest:arrest.progress,slots:cops.map(u=>[u.station?.name,+(u.x-player.x).toFixed(2),+(player.z-u.z).toFixed(2),+u.v.toFixed(1)])})
 if(speed===8)assert.equal(arrest.progress,1,'a rolling box can complete an arrest')
 else if(speed)assert.equal(arrest.progress,0)
 else {
  assert(arrest.progress>.6)
  assert.equal(new Set(cops.map(u=>u.station.name)).size,4)
  for(const u of cops){
   const along=player.z-u.z,side=u.x-player.x
   assert(Math.abs(along-u.station.a)<2.5&&Math.abs(side-u.station.l)<1.2,'missed '+u.station.name)
  }
 }
 return cops
}
const start=[[-3,12,8],[-3,19,13],[3,13,9],[0,-11,3]]
run(0,false,6.2,start)
run(0,true,6.2,start)
run(0,false,2.5,[[0,10,6],[0,18,7],[0,27,9],[0,-11,3]])
run(16,false,6.2,[[0,11,4],[-3,7,5],[3,9,4],[0,21,6]])
run(8,false,6.2,[[-3,12,4],[3,13,5],[0,38,6],[0,-10,0]])
