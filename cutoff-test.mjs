import assert from 'node:assert/strict'
import {createPolice} from './src/police.js'
import {Arrest} from './src/arrest.js'
import {Wanted} from './src/heat.js'
import {G,player} from './src/game.js'

const car=(x,z,yaw=0,v=0)=>({x,z,yaw,v,y:5,rate:0,side:0,impact:0})
// Exercise the current pursuit controller. Three units coordinate a pass
// and the lead unit warns before it brakes across the bike's lane.
function run(width,blocked=false,turn=false,speed=16){
 const dx=Math.min(2.85,width-1.1)
 const pattern=[[-dx,1,5],[dx,8,2],[0,14,2]]
 const dt=1/120,cops=[],wanted=new Wanted(),arrest=new Arrest(),noop=()=>{}
 Object.assign(player,car(0,0,0,speed),{air:false,deck:null,shove:0})
 Object.assign(G,{elapsed:0,weather:0,blocks:{approach:()=>true},rideLog:{mark:noop},collisionTime:0,crashTimer:0})
 const police=createPolice({world:{surface:()=>0,collide:(x,z)=>({x,z,hit:null}),height:()=>5,within:()=>false},
  ctx:{},flares:{hide:noop},empty:[],cops,returning:[],squad:[],wanted,arrest,showActor:noop,
  nearest:({x})=>({d:Math.abs(x)-width,s:{r:width}}),heightOf:()=>5,sampleHeight:()=>5,nextDeck:()=>null,
  barrier:(_,x)=>blocked&&Math.abs(x)>2,air:{leave:noop,step:noop,sees:()=>false},tone:noop,screech:noop,events:{knock:noop},
  patrol:{project:q=>q,route:(_,q)=>[q]},inCamera:()=>true,put:noop,district:noop,fmt:noop,panel:noop})
 G.scanner=G.instruments={reset:noop};police.reset();wanted.add(76);wanted.advance(dt,0)
 for(const [x,z,v] of pattern){
  const u=police.car.fresh(car(x,z,0,v+speed))
  cops.push(Object.assign(u,{id:cops.length,slot:cops.length,age:4,rest:.65,t:0,job:'tail',type:'cop',seen:true,path:[],repath:0}))
 }
 const lead=cops[0],log=[]
 for(let i=0;i<120*4;i++){
  if(i===48&&turn)player.yaw=Math.PI/2
  player.z-=speed*dt*Math.cos(player.yaw)
  player.x+=speed*dt*Math.sin(player.yaw)
  const x=lead.x,z=lead.z
  G.elapsed+=dt;police.step(dt)
  assert(Math.hypot(lead.x-x,lead.z-z)<.45)
  if(lead.job!==log.at(-1)?.job)log.push({job:lead.job,t:G.elapsed,ahead:player.z-lead.z,x:lead.x})
  if(turn&&i>52)break
  if(width===5&&!blocked){
   assert(!police.car.touch(lead,player.x,player.z,.43,player.y))
   assert(Math.abs(lead.x)<=width-1)
  }
  if(lead.job==='block'&&Math.abs(lead.x-player.x)<.95&&player.z-lead.z>5){
   log.push({job:'blocked lane',t:G.elapsed});break
  }
 }
 return log
}

for(const speed of [16,34]){
 const actions=run(5,false,false,speed)
 assert.deepEqual(actions.map(a=>a.job),['lead','block','blocked lane'])
 assert(actions[1].ahead>=10)
 assert(actions[2].t-actions[1].t>.3)
}
for(const actions of [run(2.6),run(5,true)]){
 assert(actions.every(a=>a.job!=='lead'&&a.job!=='block'))
}
assert.deepEqual(run(5,false,true).map(a=>a.job),['lead','arrive'])
console.log('Coordinated cutoffs, lane clearance, narrow roads and turn abort passed')
