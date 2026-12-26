// Run with Node 24. Exercise the real meshes and joints without a GPU.
// The canvas stub skips texture painting. This checks geometry, not frame rate.
import assert from 'node:assert/strict'
import './src/core/still.ts'
import * as T from 'three/webgpu'
import {cameraGuard} from './src/cameraGuard.js'
import {createBikeModel} from './src/bikeModel.js'
import {G,player} from './src/game.js'

function canvas(width=300,height=150){
 const gradient=()=>({addColorStop(){}})
 const context=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:gradient,createRadialGradient:gradient
 },{get:(target,key)=>target[key]??(()=>{})})
 return {width,height,getContext:()=>context}
}
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return canvas()}}
G.scene=new T.Scene()
G.scene.matrixWorldAutoUpdate=false
G.tex.sky={image:canvas(512,256)}
G.shadowMat=new T.MeshBasicMaterial()
const model=createBikeModel({T,V:T.Vector3,canvas,texture:c=>new T.CanvasTexture(c)})
model.makeBike()
assert(G.brakeLight.parent && G.brakeLight.userData.live)
const materials=new Map()
G.bike.traverse(o=>{
 if(!o.isMesh)return
 const {attributes,index}=o.geometry
 for(const a of Object.values(attributes))assert(a.array.every(Number.isFinite))
 if(index)assert(index.array.every(n=>n<attributes.position.count))
 if(o.material.isMeshStandardMaterial)materials.set(o.material,o.material.roughness)
})
G.wetGlass.frame(1/60,true,24,1,false)
G.wetGlass.frame(1/60,false,24,0,false)
for(const [m,rough] of materials)assert.equal(m.roughness,rough)

function pose(view,speed,lean,wheel){
 G.view=view
 G.armature.visible=G.helmet.visible=G.torso.visible=view!==1
 G.bars.rotation.y=lean*.2
 Object.assign(player,{v:speed,headDip:0,lean,wheel})
 model.animateCockpit(player,1/60)
 G.scene.updateMatrixWorld()
 let meshes=0,triangles=0
 G.bike.traverseVisible(o=>{
  assert(o.matrixWorld.elements.every(Number.isFinite))
  if(!o.isMesh)return
  meshes++
  triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
 })
 return {meshes,triangles}
}
// Upper bounds are the pre-upgrade model at 9ea57c2. Count attached
// meshes even if they fall outside the camera's viewing frustum.
const chase=pose(0,0,0,0),cockpit=pose(1,21,-.5,.65)
console.log({chase,cockpit})
assert(chase.meshes<=337 && chase.triangles<=159198)
assert(cockpit.meshes<=295 && cockpit.triangles<=123656)
for(const side of [-1,1]){
 pose(2,32,side*.6,.87)
 const remount=model.releaseRider()
 for(const t of [0,.1,.3,.6,1]){
  model.braceRider(t,side,Math.max(0,t-.3))
  assert(Number.isFinite(model.riderFloor(G.rider,()=>0)))
 }
 remount()
 assert.deepEqual(pose(0,0,0,0),chase)
}

// Match the render loop. A helmet clearance probe walks up to the bike
// before the scene updates. Every sibling still needs the new world pose.
let wall=Infinity
const guard=cameraGuard({
 moving:[],height:()=>0,within:x=>Math.abs(x-player.x)>wall,collide:()=>({hit:null})
},{})
const camera=new T.PerspectiveCamera(68,1.6,.08,40000),head=new T.Vector3()
const expected=new T.Matrix4()
let worst=0,stale=0,frames=0,affected=0,limited=0
for(const view of [0,2])for(const side of [-1,1]){
 for(const limit of [Infinity,.48,0])for(let i=0;i<30;i++){
  wall=limit
  const progress=i/29,lean=side*.65*Math.sin(Math.PI*progress)
  player.x+=.21;player.z-=.32
  G.bike.position.set(player.x,2+.12*progress,player.z)
  G.bike.rotation.set(.06,side*progress,lean,'YXZ')
  G.torso.rotation.z=lean*.2
  G.torso.position.x=lean*.098
  G.bars.rotation.y=lean*.14
  model.spin[0].rotation.x-=.9
  model.spin[1].rotation.x-=.9
  G.view=view
  model.animateCockpit(Object.assign(player,{v:22,lean,wheel:0}),1/60)
  guard.prepare(player,camera,[])
  guard.tuck(G.bike,G.helmet,head)
  if(Math.abs(G.bike.rotation.z)<Math.abs(lean))limited++
  G.scene.updateMatrixWorld()
  let count=0
  // Compose from local transforms independently, without any getter
  // that would silently refresh stale matrices before the assertion.
  function check(node,parent){
   const m=new T.Matrix4().multiplyMatrices(parent,node.matrix)
   if(node.isMesh&&node.visible&&!m.equals(node.matrixWorld)){
    count++
    const a=m.elements,b=node.matrixWorld.elements
    worst=Math.max(worst,Math.hypot(a[12]-b[12],a[13]-b[13],a[14]-b[14]))
   }
   for(const child of node.children)if(child.visible)check(child,m)
  }
  check(G.bike,expected)
  stale=Math.max(stale,count);frames++;if(count)affected++
 }
}
console.log('Chase turns',{frames,limited,affected,stale,worst})
assert(limited>0,'test must include a clearance correction')
assert.equal(stale,0,'bike or rider parts stayed behind during a turn')
