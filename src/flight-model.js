// Make a self-contained model while the source bitmaps and the three height
// bands are still resident. The street renderer releases its copies after upload.
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace,
 PlaneGeometry,BoxGeometry,BufferAttribute,InstancedMesh,MeshBasicNodeMaterial,Matrix4,
 Vector3,Quaternion,Color,Mesh,Scene} from 'three/webgpu'
import {GG,world,cable} from './features/bridges/gg'

function picture(size,h=size){
 const cv=document.createElement('canvas')
 cv.width=size;cv.height=h
 return cv.getContext('2d',{willReadFrequently:true})
}
function raster(image){
 const t=new DataTexture(new Uint8Array(image.data.buffer),image.width,image.height)
 t.colorSpace=SRGBColorSpace
 t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true
 t.needsUpdate=true
 return t
}
function streets(g,roads){
 const unit=g.canvas.width/16384
 g.save();g.scale(unit,unit);g.translate(8192,8192)
 g.lineCap=g.lineJoin='round'
 const levels=[new Path2D(),new Path2D(),new Path2D()]
 for(const s of roads){
  if(s.e.tunnel||s.bridge||s.closed)continue
  const path=levels[s.fw?2:s.r>=6?1:0]
  path.moveTo(s.x,s.z);path.lineTo(s.b.x,s.b.z)
 }
 for(const [i,path] of levels.entries()){
  g.lineWidth=[6,11,17][i];g.strokeStyle=['#46526280','#4c5565bc','#524e50d9'][i];g.stroke(path)
  if(i){g.lineWidth=i===1?3:8;g.strokeStyle='#f9e5bc9c';g.stroke(path)}
 }
 g.restore()
}
function peninsula(land,roads,a,size){
 const g=picture(size)
 g.drawImage(land.shore.image,0,0,size,size)
 const shore=g.getImageData(0,0,size,size).data
 g.drawImage(land.city.image,0,0,size,size)
 streets(g,roads)
 // Building shadows on the photograph anchor the skyline during the tilt.
 const scale=size/16384
 g.save();g.scale(scale,scale);g.translate(8192,8192)
 g.fillStyle='#0b254344'
 for(let i=0;i<a.x.length;i++){
  if(a.h[i]<140)continue
  const x=a.x[i]/4,z=a.z[i]/4,h=a.h[i]/10,w=a.w[i]/20
  g.beginPath();g.moveTo(x-w,z);g.lineTo(x+w,z)
  g.lineTo(x+w+h*.8,z-h*.65);g.lineTo(x-w+h*.8,z-h*.65);g.fill()
 }
 g.restore()
 const photo=g.getImageData(0,0,size,size)
 for(let j=3;j<photo.data.length;j+=4)photo.data[j]=shore[j-3]
 g.canvas.width=1
 return raster(photo)
}
function region(land,size){
 const g=picture(size,size*2)
 g.drawImage(land.bay.image,0,0,size,size*2)
 const image=g.getImageData(0,0,size,size*2)
 // The two halves of bay.webp correspond to layers 1 and 2 in the
 // distance field. Store water coverage in alpha beside the matching pixels.
 const data=land.nor.image.data
 for(let y=0;y<size*2;y++){
  const row=(1024+Math.floor(y*1024/size))*1024
  for(let x=0;x<size;x++)
   image.data[(x+y*size)*4+3]=data[(row+Math.floor(x*1024/size))*4+2]
 }
 g.canvas.width=1
 return raster(image)
}
function terrain(height,segments){
 const geo=new PlaneGeometry(2,2,segments,segments)
 geo.rotateX(-Math.PI/2)
 const pos=geo.attributes.position
 const span=u=>u*10500+Math.sign(u)*55000*Math.abs(u)**17
 for(let i=0;i<pos.count;i++){
  const x=span(pos.getX(i)),z=span(pos.getZ(i))
  pos.setXYZ(i,x,Math.max(0,height(x,z)),z)
 }
 geo.computeVertexNormals()
 return geo
}
function skyline(a,roads,on,low){
 const geo=new BoxGeometry(),mat=new MeshBasicNodeMaterial({vertexColors:true,toneMapped:false})
 const normals=geo.getAttribute('normal')
 const shade=new Float32Array(normals.count*3)
 for(let i=0;i<normals.count;i++){
  const light=normals.getY(i)>0?1:.67-.19*normals.getX(i)+.12*normals.getZ(i)
  shade.set([light,light,light],i*3)
 }
 geo.setAttribute('color',new BufferAttribute(shade,3))
 const blocks=[],colors=[],p=new Vector3(),q=new Quaternion(),scale=new Vector3()
 const up=new Vector3(0,1,0),forward=new Vector3(0,0,1)
 function box(x,y,z,w,h,d,rotation,color){
  blocks.push(new Matrix4().compose(p.set(x,y,z),rotation,scale.set(w,h,d)))
  colors.push(color)
 }
 // Same units and orientation as the source's far building table. Smaller
 // houses are already represented by the overhead image.
 const tones=[0x98acba,0xcebda5,0xc8c4bb,0xb4c0c4,0xe3d1ae]
 for(let i=0;i<a.x.length;i++){
  if(a.h[i]<(low?200:150))continue
  const h=a.h[i]/10
  box(a.x[i]/4,a.y[i]/10+(h-8)/2,a.z[i]/4,a.w[i]/10,h+8,a.d[i]/10,
   q.setFromAxisAngle(up,-a.yaw[i]*Math.PI/255),tones[i%tones.length])
 }
 function beam(a,b,w,h,color){
  const v=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z),len=v.length()
  if(len<.05)return
  box((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,w,h,len+.45,q.setFromUnitVectors(forward,v.normalize()),color)
 }
 const orange=0xf86638
 for(const s of roads){
  if(!s.bridge||s.e.tunnel)continue
  const golden=s.n==='Golden Gate Bridge'
  if(!golden&&s.n!=='Bay Bridge'&&!(s.fw&&s.x>4550&&s.z< -2000))continue
  const left=on(s,0),right=on(s,s.l)
  beam(left,right,golden?28:Math.max(15,2*s.r),6,golden?0xca5032:0xc9c8ba)
  if(golden)beam({...left,y:left.y+3},{...right,y:right.y+3},20,1,0x747881)
 }
 function point(u,v,y){
  const [x,z]=world(v,-u)
  return {x,z,y}
 }
 for(const u of [0,GG.main]){
  for(const v of [-GG.plane,GG.plane])beam(point(u,v,-2),point(u,v,GG.top),8,10,orange)
  for(const y of [80,128,177,220])beam(point(u,-GG.plane,y),point(u,GG.plane,y),6,7,orange)
 }
 for(const v of [-GG.plane,GG.plane]){
  let last
  for(let u=GG.s1;u<=GG.n1;u+=GG.hang){
   const top=point(u,v,cable(u,()=>76))
   if(last)beam(last,top,3,3,orange)
   if(top.y>80)beam(point(u,v,74),top,1.2,1.2,orange)
   last=top
  }
 }
 const towers=new InstancedMesh(geo,mat,blocks.length),color=new Color()
 for(let i=0;i<blocks.length;i++){
  towers.setMatrixAt(i,blocks[i]);towers.setColorAt(i,color.setHex(colors[i]).convertLinearToSRGB())
 }
 towers.frustumCulled=false
 return towers
}
// Ripple detail is independent of the street water shader.
function waterDetail(land){
 const g=picture(256)
 g.drawImage(land.waves.image,0,0,256,256)
 const image=g.getImageData(0,0,256,256)
 const t=raster(image)
 t.colorSpace=''
 return t
}
export function buildFlightModel(ctx,roads,on){
 const land=ctx.flightLand,low=ctx.quality==='low',a=ctx.far.a
 const scene=new Scene(),ground=new Mesh(terrain(land.height,low?320:544),new MeshBasicNodeMaterial({toneMapped:false}))
 ground.frustumCulled=false
 const buildings=skyline(a,roads,on,low)
 scene.add(ground,buildings)
 return {scene,ground,buildings,waves:waterDetail(land),city:peninsula(land,roads,a,low?1536:3072),bay:region(land,low?1024:1536)}
}
