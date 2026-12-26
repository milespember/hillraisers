import assert from 'node:assert/strict'
import {cameraGuard,remountProgress} from './src/cameraGuard.js'

// A fallen rider's view travels from road level over the middle of a
// stationary vehicle. Include short gaps and wide screens at low fps.
let cases=0,worst=0
for(const hz of [20,24,30,60,120])for(const distance of [6,8,9.6,11,14,19,22])for(const high of [1.5,1.94,2.14,3.6]){
 const dt=1/hz,p={x:distance,y:0,z:0},target={...p,y:1.64}
 const ref={x:distance/2,z:0,y:0,yaw:0,len:7,wide:2,high}
 const world={moving:[{...ref,ref}],height:()=>0,within:()=>false,collide:()=>({hit:null})}
 const guard=cameraGuard(world,{}),camera={position:{x:0,y:.51,z:0},fov:81,aspect:2.1,near:.08}
 const track={time:0,delay:0,duration:Math.min(1.45,Math.max(.44,.14+distance/17))}
 guard.prepare(p,camera,[])
 guard.protect(p,camera,1,true,dt,null)
 let prev={...camera.position},over=false
 for(let i=0;i<3*hz;i++){
  const t=remountProgress(track,dt,guard.pace),c=camera.position
  c.x=distance*t;c.y=.51+(1.64-.51)*t
  guard.prepare(p,camera,[])
  guard.protect(p,camera,1,true,dt,target)
  const v=Math.abs(c.y-prev.y)*hz
  worst=Math.max(worst,v)
  assert(v<8,JSON.stringify({hz,distance,high,v,i,c,prev}))
  if(Math.abs(c.x-ref.x)<1){
   over=true
   assert(c.y>high+.20,'lens inside roof')
  }
  prev={...c}
 }
 assert(over&&prev.x===distance&&Math.abs(prev.y-target.y)<.01)
 cases++
}
console.log('Obstructed remounts',cases,'max vertical speed',worst)

// Direct paths straight through a street post should move around it
// instead of swapping to the far side in a single frame.
for(const hz of [20,24,30,60,120]){
 const dt=1/hz,post={x:4,y:0,z:0,r:.2,kind:'pole'},p={x:8,y:0,z:0}
 const w={moving:[post],height:()=>0,within:()=>false,collide:()=>({hit:null})}
 const guard=cameraGuard(w,{}),c={x:0,z:0,y:2},camera={position:c,fov:58,aspect:1.67,near:.1}
 for(let i=0;i<2*hz;i++){
  const before={...c}
  c.x=Math.min(i*dt*14,8);c.z=0
  guard.prepare(p,camera,[])
  guard.protect(p,camera,0,true,dt,null)
  assert(Math.hypot(c.x-4,c.z)>.42)
  assert(Math.hypot(c.x-before.x,c.z-before.z)*hz<20,JSON.stringify({hz,i,c,before}))
 }
 assert(c.x===8&&c.z===0)
}
console.log('Cleared posts at 20, 24, 30, 60 and 120 fps')

// Squeezing past a parked car in the helmet view. The physics lets the bike
// within 34.5 cm of its sheet metal. That used to lift the eye onto the roof.
{
 const parked=(x,z,r)=>{const cz=Math.max(-1.38,Math.min(1.38,z)),d=Math.hypot(x,z-cz),R=r+.88;return d<R?{x:x*R/d,z:cz+(z-cz)*R/d,nx:x/d,nz:(z-cz)/d,hit:{kind:'car'}}:{x,z,hit:null}}
 const w={moving:[],height:()=>0,within:()=>false,collide:parked}
 let high=0
 for(const lean of [-.6,-.3,0,.3,.6]){
  const guard=cameraGuard(w,{}),c={},camera={position:c,fov:91,aspect:1.78,near:.08,rotateX(){}}
  for(let i=0;i<120;i++){
   const p={x:1.227,y:0,z:-5+i/12,v:10,lean}
   c.x=p.x-1.6*Math.sin(lean)*.5;c.y=1.6;c.z=p.z+.09
   guard.prepare(p,camera,[]);guard.protect(p,camera,1,false,1/120,null)
   high=Math.max(high,c.y)
  }
 }
 console.log('Eye height beside a parked car',high.toFixed(2))
 assert(high<1.62)
}

// A camera following a remount must keep up once the bike accelerates.
for(const hz of [20,60,120]){
 const world={moving:[],height:()=>0,within:()=>false,collide:()=>({hit:null})}
 const guard=cameraGuard(world,{}),camera={position:{x:0,y:2,z:0},near:.08,fov:75,aspect:1.8}
 for(let i=0;i<=hz;i++){
  const p=Object.freeze({x:32*i/hz,y:0,z:0,v:32})
  camera.position.x=p.x
  guard.prepare(p,camera,[])
  guard.protect(p,camera,0,true,1/hz,null)
  assert.equal(camera.position.x,p.x)
  assert.equal(guard.behind(p),0)
 }
}

// A diagonal bridge rail is streamed in next to the falling rider. Its
// square bounds cover the previous eye position, but its disc does not.
{
 const w={moving:[],height:()=>0,within:()=>false,collide:()=>({hit:null})}
 const p=Object.freeze({x:0,y:0,z:0,v:0}),guard=cameraGuard(w,{})
 const c={x:0,y:1.52,z:0},camera={position:c,near:.08,aspect:1.6,fov:70}
 guard.prepare(p,camera,[])
 guard.protect(p,camera,1,true,1/60,null)
 w.moving.push({kind:'rail',r:1.5,x:1.7,y:0,z:1.63})
 guard.prepare(p,camera,[])
 guard.protect(p,camera,1,true,1/60,null)
 assert.equal(c.y,1.52)
}

// A crash while the camera is already above a vehicle must start at the
// rendered height. The first fall frame used to add the same lift twice.
{
 const ref={x:0,y:0,z:0,len:4,wide:2,high:2.1,yaw:0}
 const w={moving:[{...ref,ref}],height:()=>0,within:()=>false,collide:()=>({hit:null})}
 const guard=cameraGuard(w,{}),p={x:0,y:0,z:0}
 const c={x:0,y:1.6,z:0},cam={position:c,near:.08,aspect:1.6,fov:70}
 guard.prepare(p,cam,[])
 guard.protect(p,cam,1,false,1/60,null)
 const start=c.y
 assert(start>ref.high)
 guard.beginFall()
 c.y-=.1
 guard.protect(p,cam,1,true,1/60,null)
 assert.equal(c.y,start)
}
