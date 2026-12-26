import * as THREE from 'three/webgpu'
import * as TSL from 'three/tsl'
import { KINDS } from './kinds'
import type { Fleet } from './fleet'

const { Fn, If, vec2, vec3, texture, abs, sign, clamp, length, positionWorld, cameraPosition } = TSL as any
const SUV=KINDS.findIndex(k=>k.id==='suv')
const PATROL=512 // Upstream uses 128 and 256 for taxi passengers.

// Atlas in local vehicle metres. Paint on the original sheet metal so the
// door seams, shading, glass, reflections and moving wheels stay intact.
function graphics(){
 const c=document.createElement('canvas')
 c.width=2048;c.height=1024
 const g=c.getContext('2d')!
 const black='#101822',paper='#fcfcf8',gold='#dbac50'
 const rect=(x:number,y:number,w:number,h:number,col:string)=>{g.fillStyle=col;g.fillRect(x,y,w,h)}
 const label=(text:string,x:number,y:number,size:number,color:string,width:number)=>{
  g.font='italic 900 '+size+'px Arial, sans-serif';g.textAlign='center';g.fillStyle=color;g.fillText(text,x,y,width)
 }
 rect(0,0,2048,1024,black)
 // Side reads left to right on either flank, from nose to tail.
 rect(523,0,892,512,paper)
 rect(523,341,892,42,'#163957');rect(523,391,892,8,gold)
 rect(523,124,892,5,gold)
 const star=(x:number,y:number,r:number)=>{
  g.save();g.translate(x,y);g.beginPath()
  for(let i=0;i<14;i++){
   const t=i*Math.PI/7,s=i%2?r*.63:r
   g.lineTo(s*Math.sin(t),-s*Math.cos(t))
  }
  g.closePath();g.fillStyle=gold;g.fill();g.lineWidth=5;g.strokeStyle=black;g.stroke()
  for(const [j,col] of [black,paper,'#29597a'].entries()){
   g.fillStyle=col;g.beginPath();g.arc(0,0,r*(.5-j*.065),0,2*Math.PI);g.fill()
  }
  g.strokeStyle=paper;g.lineWidth=4;g.beginPath()
  for(const a of [-17,17]){g.moveTo(a,-16);g.lineTo(a,14)}
  g.moveTo(-26,7);g.lineTo(26,7);g.moveTo(-22,-14);g.quadraticCurveTo(0,14,22,-14);g.stroke();g.restore()
 }
 star(690,228,101)
 label('S A N   F R A N C I S C O',1090,326,49,black,566)
 label('P O L I C E',1090,219,114,black,578)
 label('T R A F F I C    U N I T',968,374,33,paper,710)
 label('911',367,148,59,paper,174)
 label('EMERGENCY',367,175,20,paper,180)
 label('S F P D',1690,153,39,paper,151)
 // Hood and liftgate.
 label('POLICE',513,872,179,paper,925)
 label('SAN FRANCISCO',514,697,50,gold,762)
 label('POLICE',1542,739,125,paper,745)
 rect(1196,759,694,10,gold)
 const map=new THREE.CanvasTexture(c)
 map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4
 return map
}
export function patrolFinish(){
 const atlas=graphics()
 return (base:any,p:any,paint:any,flags:any)=>Fn(()=>{
  const tint=vec3(base).toVar()
  If(flags.div(PATROL).floor().mod(2).greaterThan(.5).and(paint.greaterThan(.2)),()=>{
   const detail=clamp(length(positionWorld.sub(cameraPosition)).mul(.48).log2(),0,6)
   const sample=(u:any,v:any)=>texture(atlas,vec2(u,v.oneMinus())).level(detail).rgb
   const coat=vec3(.005,.008,.014).toVar()
   If(abs(p.x).greaterThan(.79).and(p.y.lessThan(1.34)),()=>{
    coat.assign(sample(clamp(p.z.mul(sign(p.x)).mul(-1/5.2).add(.5),.002,.998),clamp(p.y.mul(-.37).add(.53),.004,.494)))
   }).ElseIf(p.z.greaterThan(1.26).and(p.y.greaterThan(1.19)),()=>{
    coat.assign(sample(clamp(p.x.mul(.31).add(.25),.002,.498),clamp(p.z.mul(.62).sub(.352),.504,.996)))
   }).ElseIf(p.z.lessThan(-2.32).and(p.y.lessThan(1.34)),()=>{
    coat.assign(sample(clamp(p.x.mul(-.31).add(.75),.502,.998),clamp(p.y.mul(-.97).add(1.851),.504,.996)))
   })
   tint.assign(coat)
  })
  return tint
 })()
}

// Fleet coordinates face +Z. The rider simulation faces -Z.
export function drawPatrol(fleet:Fleet,a:any,dark:number,lit:number){
 const q=a.root.quaternion, d=a.motor.turn
 d[0]=-q.z;d[1]=q.w;d[2]=q.x;d[3]=-q.y
 const {x,y,z}=a.root.position
 fleet.add(SUV,x,y,z,d,0,3.08+a.id*.07,a.motor.steer,a.motor.roll,
  PATROL|lit|16|(a.motor.braking?1:0),1,true)
 if(lit)fleet.beam(SUV,x,y,z,d,dark,a.motor.braking)
}

