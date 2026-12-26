// The solid shape of a cruiser, the bridge rail.
import assert from 'node:assert/strict'
import {depth,rail,open} from './src/bodywork.js'
import {pursuitCar} from './src/hunter.js'
// A wall along x=0. Everything with x>0 is indoors.
const wall={
 collide:(x,z,r)=>x>-r?{x:-r,z,nx:-1,nz:0,hit:{kind:'wall'}}:{x,z,nx:0,nz:0,hit:null},
 blocked:(x,z,r)=>x>-r,within:x=>x>0,surface:()=>0
}
assert(open(wall,-4,0,0)&&!open(wall,-2,0,0))
assert.equal(depth(wall,-1.03,0,0,0),0,'parallel to the wall it just fits')
assert(depth(wall,-1.03,0,.3,0)>.4,'a turned corner reaches into the wall')
assert(depth(wall,1.5,0,0,0)>1,'indoors is never free, however far from the wall')
// Drive at the wall from many angles. No corner may end up behind it.
const car=pursuitCar({world:wall,squad:[],nearest:()=>({d:-5}),nextDeck:()=>null,sampleHeight:()=>5,barrier:()=>false,wet:()=>false,others:()=>[]})
let worst=0
for(let a=-1.4;a<=1.4;a+=.1)for(const v of [6,14,24]){
 const u=car.fresh({x:-9,z:0,y:5,yaw:Math.PI/2+a,v,type:'cop',deck:null,id:1})
 for(let i=0;i<360;i++){
  car.drive(u,{x:6,z:u.z-8*Math.cos(u.yaw)},v,1/120,{bold:true})
  for(const d of [2.5,-2.5])for(const w of [.95,-.95])worst=Math.max(worst,u.x+d*Math.sin(u.yaw)+w*Math.cos(u.yaw))
  assert(Number.isFinite(u.x+u.z+u.v+u.yaw))
 }
}
console.log('Deepest corner behind the wall',worst.toFixed(3),'m')
assert(worst<.2)
// A deck 10 m wide along z.
const project=(s,x,z)=>({s,x:0,z,d:Math.abs(x)-s.r}),deck={r:5}
assert.equal(rail(project,deck,{x:0,z:0},3.7,1),null)
assert(Math.abs(rail(project,deck,{x:3.8,z:0},4.4,1).x-3.88)<.01,'held at the rail')
assert.equal(rail(project,deck,{x:4.6,z:0},4.4,1),null,'may always come back')
console.log('Bodywork and bridge rail passed')
