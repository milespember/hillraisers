// Freeway cars run by the clock. Near the rider they must brake for whatever
// is in their lane, queue up, and win the lost metres back afterwards.
import assert from 'node:assert/strict'
import {blocks,drive,lanePosition,startDelay} from './src/features/freeway/follow.ts'
const lane=(x=0)=>{const n=90,step=11,p=[];for(let i=0;i<n;i++)p.push(x,5,i*step,1);return {p:new Float32Array(p),t:{start:0,n,step,len:(n-1)*step,v:29,near:[0,(n-1)*step],box:[x,0,x,(n-1)*step]}}}
const box=(x,z,o={})=>({x,y:5,z,sy:0,cy:1,speed:0,len:5.15,wide:2.03,...o})
const {p,t}=lane(),list=[]
assert.equal(blocks(t,p,[box(.4,300)],list).length,1)
assert(Math.abs(list[0].s-300)<.01)
assert.equal(blocks(t,p,[box(3.7,300)],list).length,0,'next lane is free')
assert.equal(blocks(t,p,[box(0,300,{y:12})],list).length,0,'a deck overhead is free')
assert.equal(blocks(t,p,[box(2.9,300,{sy:1,cy:0})],list).length,1,'a cruiser parked across reaches into the lane')
// Four cars 45 m apart meet a roadblock, which leaves after 12 s.
function run(dt){
 const cars=[0,1,2,3].map(i=>({at:150-45*i,st:undefined})),half=2.3
 let worst=Infinity,maxBrake=0,time=0,cleared=0
 for(;time<150;time+=dt){
  const list=time<12?blocks(t,p,[box(0,420)],[]):[]
  let lead=null
  for(const c of cars){
   const v0=c.st?.v??t.v,s=c.at+t.v*time-(c.st?.lag??0)
   c.st=drive(c.st,s,half,t.v,list,lead,dt)||undefined
   const v=c.st?.v??t.v
   if(v<t.v-.5)maxBrake=Math.max(maxBrake,(v0-v)/dt)
   if(time<12)worst=Math.min(worst,420-2.575-(s+half))
   if(lead)worst=Math.min(worst,lead.s-lead.half-(s+half))
   lead=c.st?{s,half,v}:null
   assert(Number.isFinite(s)&&v>=0&&v<t.v*1.2)
  }
  if(!cleared&&time>12&&cars.every(c=>!c.st))cleared=time
 }
 return {dt,worst:+worst.toFixed(2),maxBrake:+maxBrake.toFixed(1),cleared:+cleared.toFixed(1)}
}
for(const dt of [1/120,1/60,1/30,1/15]){
 const r=run(dt);console.log(r)
 assert(r.worst>.4,'touched the car ahead')
 assert(r.maxBrake<=9.1)
 assert(r.cleared>12,'never caught up with the clock')
}
console.log('Freeway cars stop, queue and recover at 15 to 120 fps')

// Stopping 140 m short of the exit stays put across scheduled wraps.
for(const distance of [0,50,139,140,141,720,1225]){
 assert.equal(lanePosition(472+distance,distance,612),472)
}
assert.equal(lanePosition(620,6,612),2)
assert.equal(lanePosition(5,15,612),602)

// A new barricade appears too close for the normal braking curve. The
// vehicles behind it still have to respect the stop at low render rates.
for(const dt of [1/120,1/30,1/15,.1]){
 const fixed=blocks(t,p,[box(0,300,{fixed:true,sy:1,cy:0})],[])
 let lead,tail
 for(let i=0;i<100;i++){
  const s=290+i*dt*t.v-(lead?.lag??0),back=275+i*dt*t.v-(tail?.lag??0)
  assert(s+2.3<=300-1.015+1e-6)
  assert(back+4.6<=s+1e-6)
  lead=drive(lead,s,2.3,t.v,fixed,null,dt)
  tail=drive(tail,back,2.3,t.v,[],{s,half:2.3,v:lead.v},dt)
 }
 assert.equal(lead.v,0)
 assert.equal(tail.v,0)
}

// Drop in just as the centre of a car passes the rider.
const entering=blocks(t,p,[box(0,300,{len:2.1,reserve:true,fixed:true})],[])
const hold=startDelay(301,2.3,entering)
assert(Math.abs(hold-6.95)<1e-9)
assert(startDelay(301-hold,2.3,entering)<1e-10)
assert.equal(startDelay(310,2.3,entering),0)
assert.equal(startDelay(301,2.3,blocks(t,p,[box(0,300)],[])),0)

// Drivers entering or leaving the traffic-density selection may only
// change state between close encounters, including across hour changes.
const { Encounters } = await import('./src/features/freeway/visibility.ts')
const seen = new Encounters(2)
assert(seen.include(0,1,true,.999,1))
assert(seen.include(0,2,true,.999,.4))
assert(!seen.include(1,2,true,.99,.5))
assert(!seen.include(1,3,true,.99,1))
assert(!seen.include(0,3,false,.999,.4))
assert(!seen.include(0,4,true,.999,.4))
assert(seen.include(1,5,true,.99,1))
