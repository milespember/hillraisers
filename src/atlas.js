// Animated map view. Interpolate screen-space scale and translation together
// so that a wheel gesture keeps the street under the cursor fixed throughout.
export function mapCamera(draw,measure) {
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const home={x:630,z:260,zoom:1}
 let view=home,goal=view,frame=0
 const bound=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
 function stop(){
  cancelAnimationFrame(frame)
  frame=0;goal=view
 }
 let tick
 function to(x,z,zoom,duration=275){
  // Retarget a running gesture without starving the frame loop on trackpads.
  const start=view,at=performance.now()-(frame?10:0)
  const {cy,unit}=measure()
  goal={x:bound(x,-8600,9800),z:bound(z,-8200,8900),zoom:bound(zoom,1,48),cy,unit}
  if(reduce.matches)duration=0
  tick=now=>{
   const t=duration?bound((now-at)/duration,0,1):1
   if(t===1){frame=0;view=goal;draw(view);return}
   const u=1-(1-t)**3
   // The ride card changes the usable viewport. Ease its framing with
   // the camera so the selected street doesn't jump as the card opens.
   const from=(start.unit??unit)*start.zoom,to=unit*goal.zoom
   const scale=from+(to-from)*u
   const v=u*to/scale,zoom=start.zoom+(goal.zoom-start.zoom)*u
   view={x:start.x+(goal.x-start.x)*v,z:start.z+(goal.z-start.z)*v,
    cy:cy+((start.cy??cy)-cy)*(1-u),unit:scale/zoom,zoom}
   draw(view)
   frame=requestAnimationFrame(step)
  }
  if(!duration){cancelAnimationFrame(frame);tick(at)}
  else if(!frame)frame=requestAnimationFrame(step)
 }
 function step(now){tick(now)}
 function zoomBy(factor,dx=0,dz=0){
  const next=bound(goal.zoom*factor,1,48)
  if(next===1)return reset(155)
  const delta=1/goal.zoom-1/next
  to(goal.x+dx*delta,goal.z+dz*delta,next,155)
 }
 function reset(duration){to(home.x,home.z,home.zoom,duration)}
 return {stop,to,zoomBy,reset,get moving(){return !!frame},get view(){return view}}
}

// At overview scales each frame would otherwise retrace the entire SF network.
// Bake the two road densities once, and use local vector streets at riding scale.
export function cityChart(roads,hills,land){
 const {w,h,s,x0,z0,a}=hills
 const relief=document.createElement('canvas')
 relief.width=w;relief.height=h
 const g=relief.getContext('2d'),pixels=g.createImageData(w,h)
 for(let i=0;i<a.length;i++){
  const height=a[i],j=i*4
  const slope=i>=w&&i%w?(2*height-a[i-1]-a[i-w])/(10*s):0
  const shade=Math.max(-18,Math.min(25,slope*66))+Math.min(28,height/67)
  const shore=height<5,coast=shore&&(a[i-1]>=5||a[i+1]>=5||a[i-w]>=5||a[i+w]>=5)
  pixels.data[j]=shore?(coast?63:19):42+shade
  pixels.data[j+1]=shore?(coast?128:53):74+shade
  pixels.data[j+2]=shore?(coast?137:68):72+shade*.68
  pixels.data[j+3]=255
 }
 g.putImageData(pixels,0,0)
 // Use the same overhead imagery and distance-to-shore texture as the
 // opening flight. Keep the coarse elevation map for outlying terrain.
 const layers=[]
 let photo
 if(land?.city.image instanceof ImageBitmap && land.shore.image instanceof ImageBitmap && land.city.image.width && land.shore.image.width){
  photo=document.createElement('canvas')
  const size=photo.width=photo.height=Math.min(2048,land.shore.image.width)
  const p=photo.getContext('2d',{willReadFrequently:true})
  p.drawImage(land.shore.image,0,0,size,size)
  const water=p.getImageData(0,0,size,size).data
  p.drawImage(land.city.image,0,0,size,size)
  const image=p.getImageData(0,0,size,size),rgb=image.data
  for(let i=0;i<rgb.length;i+=4){
   const d=water[i]
   if(d>128){
    const rim=Math.max(0,1-(d-128)/105)
    rgb[i]=19+rim*7;rgb[i+1]=53+rim*35;rgb[i+2]=68+rim*31
   }else{
    rgb[i]=11+rgb[i]*.29;rgb[i+1]=35+rgb[i+1]*.38;rgb[i+2]=44+rgb[i+2]*.31
   }
  }
  p.putImageData(image,0,0)
  // Feather the edge of the source photograph into the background.
  for(let i=0;i<4;i++){
   const edge=p.createLinearGradient(0,0,0,size*.025)
   edge.addColorStop(0,'#133544');edge.addColorStop(1,'#13354400')
   p.fillStyle=edge;p.fillRect(0,0,size,size*.025)
   p.translate(size,0);p.rotate(Math.PI/2)
  }
 }
 function terrain(ctx){
  if(photo)ctx.drawImage(photo,-8192,-8192,16384,16384)
  else ctx.drawImage(relief,x0,z0,w*s,h*s)
  ctx.beginPath()
  for(let d=-10000;d<=10000;d+=2000){
   ctx.moveTo(-12000,d);ctx.lineTo(12000,d)
   ctx.moveTo(d,-12000);ctx.lineTo(d,12000)
  }
  ctx.lineWidth=10;ctx.strokeStyle='#a7e5f013';ctx.stroke()
 }
 function streets(ctx,list,k,overview){
  ctx.lineJoin=ctx.lineCap='round'
  const lines=[new Path2D(),new Path2D(),new Path2D()]
  for(const r of list){
   if(r.closed||overview&&r.r<=4&&!r.fw)continue
   const line=lines[r.fw||r.bridge?2:r.r>=7?1:0]
   line.moveTo(r.x,r.z);line.lineTo(r.b.x,r.b.z)
  }
  const colors=overview?['#8dabaa99','#d3dbbecc','#ffe4ad']:['#92b0ad','#dedccc','#ffe4ad']
  lines.forEach((line,i)=>{
   ctx.lineWidth=Math.max([1.4,2.35,3.65][i]/k,[5,7,10][i])
   ctx.strokeStyle=colors[i];ctx.stroke(line)
  })
 }
 return function paint(ctx,zoom,k,list){
  if(list){terrain(ctx);streets(ctx,list,k,false);return}
  const level=zoom>1.6?1:0
  if(!layers[level]){
   const c=layers[level]=document.createElement('canvas')
   c.width=c.height=level?3072:2048
   const b=c.getContext('2d'),scale=c.width/20000
   b.translate(c.width/2,c.height/2);b.scale(scale,scale)
   terrain(b);streets(b,roads,level?.22:.102,!level)
  }
  ctx.drawImage(layers[level],-10000,-10000,20000,20000)
 }
}
