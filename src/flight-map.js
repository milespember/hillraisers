import {MeshBasicNodeMaterial,NoToneMapping,LinearSRGBColorSpace,SRGBColorSpace,
 RenderTarget,Vector2,QuadMesh} from 'three/webgpu'
import {Fn,uniform,positionWorld,normalLocal,cameraPosition,texture,vec2,vec3,
 screenUV,renderOutput,vec4,float,mix,normalize,dot,max,abs,smoothstep,length,pow,exp,fract} from 'three/tsl'
import {buildFlightModel} from './flight-model.js'

// Created before street streaming starts. No shader in the high pass reads
// a street render target or references a street tile, texture or camera.
export function flightMap(ctx,roads,on){
 const {scene,ground,buildings,city,bay,waves}=buildFlightModel(ctx,roads,on)
 const lift=uniform(1),time=uniform(0)
 ground.material.colorNode=Fn(()=>{
  const p=positionWorld.xz,uv=p.add(8192).div(16384)
  const edge=max(abs(p.x),abs(p.y))
  const near=smoothstep(8000,8192,edge)
  const close=texture(city,uv)
  const mid=texture(bay,p.add(16384).div(32768).mul(vec2(1,.5)))
  const far=texture(bay,p.add(65536).div(131072).mul(vec2(1,.5)).add(vec2(0,.5)))
  const photo=mix(mix(close,mid,near),far,smoothstep(15400,16384,edge))
  const land=float(1).sub(smoothstep(.48,.53,photo.a))
  const n=normalize(normalLocal.mul(vec3(lift,1,lift)))
  const eye=normalize(cameraPosition.sub(positionWorld))
  const sunlight=max(dot(n,normalize(vec3(-.9,.57,.45))),0)
  const tint=photo.rgb.mul(vec3(1.02,1.07,.98))
  const earth=tint.mul(sunlight.mul(1.31).add(.58))
    .add(vec3(.16,.11,.039).mul(max(0,sunlight.sub(.53))))
  const chop=texture(waves,fract(p.mul(.00114))).r
  const swell=texture(waves,fract(p.mul(vec2(.00017,.00054)).add(time.mul(.0012)))).g
    .mul(.42).add(chop.mul(.24)).add(.68)
  const gloss=pow(max(dot(eye,normalize(vec3(.55,.85,.46))),0),13)
  const sea=vec3(.009,.043,.079).mul(swell)
   .add(vec3(.014,.063,.067).mul(float(1).sub(smoothstep(.5,.87,photo.a))).mul(float(1).sub(near.mul(.85))))
   .add(vec3(.34,.19,.081).mul(gloss).mul(swell))
  const fog=float(1).sub(exp(max(0,length(cameraPosition.sub(positionWorld)).sub(13000)).mul(-.000031)))
  const color=mix(mix(sea,earth,land),vec3(.33,.49,.59),fog.mul(fog))
  return renderOutput(vec4(color,1),NoToneMapping,SRGBColorSpace).rgb
 })()
 const r=ctx.renderer,size=new Vector2()
 // Keep the geometry for replay. Only the short transitions need targets.
 return function begin(){
  const amount=uniform(1)
  let street,relief,fade
  function targets(){
   if(!street){
    street=new RenderTarget(1,1)
    relief=new RenderTarget(1,1)
    const m=new MeshBasicNodeMaterial({depthTest:false,depthWrite:false,toneMapped:false})
    m.colorNode=mix(texture(street.texture,screenUV).rgb,texture(relief.texture,screenUV).rgb,amount)
    fade=new QuadMesh(m)
   }
   r.getDrawingBufferSize(size)
   street.setSize(size.x,size.y);relief.setSize(size.x,size.y)
  }
  return {
   draw(camera,alpha,scale,t,streetFrame,prewarm){
    if(alpha<=0)return streetFrame()
    const previous=r.getRenderTarget(),tone=r.toneMapping,space=r.outputColorSpace
    const overlap=alpha<1
    try{
     if(overlap){
      targets()
      r.setRenderTarget(street)
      streetFrame()
     }else if(prewarm)streetFrame()
     lift.value=ground.scale.y=buildings.scale.y=scale
     time.value=t
     r.toneMapping=NoToneMapping;r.outputColorSpace=LinearSRGBColorSpace
     r.setRenderTarget(overlap?relief:previous)
     r.render(scene,camera)
     if(overlap){
      amount.value=alpha
      r.setRenderTarget(previous)
      fade.render(r)
     }
    }finally{
     r.setRenderTarget(previous);r.toneMapping=tone;r.outputColorSpace=space
    }
   },
   dispose(){street?.dispose();relief?.dispose();fade?.material.dispose()}
  }
 }
}
