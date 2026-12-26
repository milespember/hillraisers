import assert from 'node:assert/strict'
import * as R from './src/wheelie.js'
import * as T from './src/tricks.js'
import {RideLog} from './src/run.js'

const road={side:0,tail:0},dt=1/120
const bike=(trip=0,v=15)=>({wheel:.65,trip,v,bank:0,rearTire:{loose:0},slope:0,ax:0,lean:0})
function run(trip,speed,active){
 const p=bike(trip,speed),b=p.balance=R.start(p)
 let dir=0
 for(let i=0;i<1200&&!b.lost;i++){
  // Short taps only. Read the actual HUD prediction at human cadence.
  if(i%18===0)dir=active?R.direction(b):0
  R.shift(p,dt,dir,road);R.reward(b,true,dt)
 }
 return b
}
let min=10,max=0
for(const v of [8,16,28])for(let trip=0;trip<40;trip++){
 const idle=run(trip,v,false),rider=run(trip,v,true)
 min=Math.min(min,idle.age);max=Math.max(max,idle.age)
 assert(idle.lost&&idle.age>1.7)
 assert(!rider.lost&&rider.points>idle.points)
 assert(rider.streak<=3)
}
console.log('120 matched rides, passive limit',min.toFixed(1),max.toFixed(1),'s')
for(const first of [-1,1]){
 const p=bike(1)
 const b=p.balance=R.start(p)
 const step=dir=>{R.shift(p,dt,dir,road);R.reward(b,true,dt)}
 for(const dir of [first,-first]){
  for(let i=0;i<140&&dir*b.side<.43;i++)step(dir)
  assert(R.direction(b)===-dir)
 }
 for(let i=0;i<155&&!b.points;i++)step(R.direction(b))
 assert(b.points===225&&b.move?.call===(first<0?'slalomLR':'slalomRL'))
 for(let i=0;i<40;i++)step(0)
 assert(b.points===225)
 p.air=true;T.frontLift(p,dt,false,true,false,false);assert.equal(p.balance,null)
 T.reset(p);assert.equal(p.wheel,0);assert.equal(p.releaseLift,false)
}
const ledger=new RideLog(1,{},()=>.999)
ledger.offer(0,false,false)
assert.equal(ledger.card.id,'lock')
const p={x:0,z:0,v:8,balance:{inGreen:true}}
let t=0
function hold(seconds,wheel=true){
 for(let i=0;i<seconds*120;i++){
  t+=dt;ledger.step(dt,t,p,wheel?t:0,0,0,0,false,0)
 }
}
hold(1);p.balance.inGreen=false;hold(1);assert(ledger.card.progress<1.01)
hold(.1,false);assert.equal(ledger.card.progress,0)
p.balance.inGreen=true;hold(2.1)
assert.equal(ledger.completed,1)
assert(ledger.payout>=425&&!ledger.card)
console.log('Slalom both ways, no duplicate payout, reset on jump, Dead center challenge passed')
