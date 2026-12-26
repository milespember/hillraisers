// Orcas-style twin lines and chevrons. The decal repeats in road metres, with
// its phase anchored at the destination so updates don't slide past the rider.
const {hypot,min,max,ceil,abs}=Math
const clamp=x=>min(1,max(0,x))
const fade=x=>{const a=clamp(x);return a*a*(3-2*a)}
function markings(T){
 const canvas=document.createElement('canvas')
 canvas.width=128;canvas.height=1024
 const g=canvas.getContext('2d')
 const wash=g.createLinearGradient(0,0,128,0)
 for(const [stop,a] of [[0,0],[.09,.38],[.5,.25],[.91,.38],[1,0]])
  wash.addColorStop(stop,'rgba(255,255,255,'+a+')')
 g.fillStyle=wash;g.fillRect(0,0,128,1024)
 for(const x of [10,112]){
  g.fillStyle='rgba(7,18,22,.30)';g.fillRect(x-1,0,10,1024)
  g.fillStyle='rgba(255,255,255,.94)';g.fillRect(x,0,8,1024)
 }
 g.lineJoin='round';g.lineCap='round'
 g.beginPath();g.moveTo(27,559);g.lineTo(64,508);g.lineTo(101,559)
 g.strokeStyle='rgba(6,16,21,.58)';g.lineWidth=22;g.stroke()
 g.strokeStyle='#fff';g.lineWidth=19;g.stroke()
 const map=new T.CanvasTexture(canvas)
 map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.colorSpace=T.SRGBColorSpace
 return map
}
const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const step=.60,capacity=380
export function roadGuide(T,ctx,height){
 const geo=new T.BufferGeometry(),material=new T.MeshBasicMaterial({
  map:markings(T),side:T.DoubleSide,transparent:true,depthWrite:false,vertexColors:true,
  toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
 })
 const mesh=new T.Mesh(geo,material)
 mesh.name='Hooligan route';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2
 ctx.scene.add(mesh)
 const attribute=(name,size)=>{
  const a=new T.BufferAttribute(new Float32Array(capacity*3*size),size).setUsage(T.DynamicDrawUsage)
  geo.setAttribute(name,a);return a
 }
 const pos=attribute('position',3),uv=attribute('uv',2),tint=attribute('color',4)
 const index=new T.BufferAttribute(new Uint16Array(capacity*12),1).setUsage(T.DynamicDrawUsage)
 geo.setIndex(index);geo.setDrawRange(0,0)
 const tiles=new Set(),legs=[],rows=[]
 let dirty=false,length=0,at=0,lastX,lastZ,progress=0,origin=0,cursor=0
 // Reproject only when one of the tiles under the visible strip is replaced.
 ctx.on('tile',t=>{if(tiles.has(t.i+'_'+t.j))dirty=true})
 function clear(){
  mesh.visible=false;dirty=false;length=0;at=progress=origin=cursor=0
  legs.length=rows.length=0;tiles.clear();geo.setDrawRange(0,0)
 }
 function plan(start,path,end,pinned){
  clear()
  // The projection is on the road even when the bike is on the shoulder.
  // Draw from there, never from the rider across a sidewalk or a building.
  if(!path.length)return
  material.color.set(pinned?0xff992e:0xdafe2e)
  let a=start
  for(let i=0;i<=path.length;i++){
   const b=i===path.length?end:path[i]
   const l=distance(a,b)
   if(l>.02){
    const road=i===0?start.s:i===path.length?end.s:a.links?.find(s=>s.a===b||s.b===b)
    if(!road||road.closed||road.e.tunnel)break
    const dx=(b.x-a.x)/l,dz=(b.z-a.z)/l
    legs.push({x:a.x,z:a.z,dx,dz,road,index:i,from:length,to:length+l})
    length+=l
   }
   a=b
  }
  dirty=!!legs.length
 }
 function along(d){
  while(at&&d<legs[at].from)at--
  while(at+1<legs.length&&d>legs[at].to)at++
  const s=legs[at],u=d-s.from
  return {x:s.x+s.dx*u,z:s.z+s.dz*u,road:s.road}
 }
 function bake(){
  dirty=false;tiles.clear();rows.length=0
  let count=0,prev=null
  origin=max(0,progress-12)
  const span=min(215,length-origin)
  for(let i=0;i<=ceil(span/step);i++){
   const d=origin+min(span,i*step),p=along(d),s=p.road,deck=s.bridge?s:null
   // Round the turn inside its intersection. Keep the sampling window short
   // on narrow roads and at each end of the route.
   const r=min(6,s.r*.95,d+.1,length-d+.1)
   const a=along(d-r),b=along(d+r)
   const norm=hypot(b.x-a.x,b.z-a.z)
   if(norm<.05){prev=null;continue}
   const nx=(a.z-b.z)/norm,nz=(b.x-a.x)/norm
   const half=min(.96,max(.55,s.r*.34))
   const offset=min(1.48,max(0,s.r-half-.45),s.r*(s.flow?.13:.34))
   const u=along(d-r*.5),v=along(d+r*.5)
   let x=(a.x+b.x+2*(u.x+p.x+v.x))*.125+nx*offset
   let z=(a.z+b.z+2*(u.z+p.z+v.z))*.125+nz*offset
   if(!deck){
    tiles.add(Math.floor(x/256)+'_'+Math.floor(z/256))
    if(!ctx.world.settled(x,z,1.2,false)){prev=null;continue}
    // A survey centre can be next to a median. Prefer the lane, then
    // the centre itself. Never connect across a missing section.
    const road=(u,v)=>[0,8,9].includes(ctx.world.surface(u,v))
    if(!road(x,z)){
     if(!road(p.x,p.z)){prev=null;continue}
     x=p.x;z=p.z
    }
   }
   const n=rows.length*3,y=height(x,z,deck)
   let good=true
   for(let j=0;j<3;j++){
    const w=(j-1)*half,u=x+nx*w,v=z+nz*w
    if(!deck&&j!==1)tiles.add(Math.floor(u/256)+'_'+Math.floor(v/256))
    const h=j===1?y:height(u,v,deck)
    if(!Number.isFinite(h)||abs(h-y)>.55)good=false
    pos.setXYZ(n+j,u,h+.038,v);uv.setXY(n+j,j*.5,(d-length)/12)
   }
   if(!good){prev=null;continue}
   const row={x,z,y,d,n}
   rows.push(row)
   if(prev&&distance(row,prev)<1.75&&abs(y-prev.y)<.62){
    for(let k=0;k<2;k++){
     const l=prev.n+k,h=n+k
     index.array.set([l,l+1,h,h,l+1,h+1],count);count+=6
    }
   }
   prev=row
  }
  geo.setDrawRange(0,count)
  pos.needsUpdate=uv.needsUpdate=index.needsUpdate=true
  lastX=lastZ=Infinity
 }
 function draw(p,active,stop=0){
  mesh.visible=false
  if(!active||!legs.length||length<4)return
  if(dirty)bake()
  if(!geo.drawRange.count)return
  mesh.visible=true
  if(hypot(lastX-p.x,lastZ-p.z)<.21)return
  lastX=p.x;lastZ=p.z
  for(const row of rows){
   const range=distance(row,p)
   const opacity=fade((range-1.65)/3.4)*fade((158-range)/52)*fade(stop?(length-row.d-stop+.5)/2:(length-row.d-1)/7)*fade((row.d-progress+1)/2)
   for(let i=row.n;i<row.n+3;i++)tint.setXYZW(i,1,1,1,opacity)
  }
  tint.needsUpdate=true
 }
 // Lock the route through intersections. Project onto a short window around
 // the last match so a nearby hairpin or parallel deck can't steal the fix.
 // Track the immutable legs separately from the HUD's look-ahead nodes.
 function track(p){
  if(!legs.length)return null
  let best=Infinity,next=cursor,d=progress
  for(let i=cursor;i<legs.length;i++){
   const s=legs[i]
   if(s.from>progress+28)break
   const x=p.x-s.x,z=p.z-s.z,u=max(0,min(s.to-s.from,x*s.dx+z*s.dz))
   const gap=hypot(x-s.dx*u,z-s.dz*u)
   if(gap>s.road.r+2.3||s.from+u<progress-6)continue
   if(p.deck&&s.road.bridge&&p.deck!==s.road&&p.deck.e!==s.road.e&&
      p.deck.a!==s.road.a&&p.deck.a!==s.road.b&&p.deck.b!==s.road.a&&p.deck.b!==s.road.b)continue
   const score=gap+.06*abs(s.from+u-progress)
   if(score<best){best=score;next=i;d=s.from+u}
  }
  if(best===Infinity)return null
  cursor=next;progress=max(progress,d)
  if(progress-origin>48&&origin+215<length)dirty=true
  const s=legs[next]
  // The projected approach may end at a tunnel portal. Reacquire outside.
  if(length-progress<1&&distance(p,along(length))>4)return null
  let i=next
  while(i+1<legs.length&&legs[i].to-progress<7)i++
  return {index:legs[i].index,remaining:length-progress,heading:Math.atan2(s.dx,-s.dz)}
 }
 function lead(p,metres,side,margin){
  if(!legs.length||metres<0||progress+metres>=length)return
  const here=along(progress)
  if(distance(here,p)>here.road.r+1||Math.cos(p.yaw-Math.atan2(here.road.dx,-here.road.dz))**2<.6)return
  const q=along(progress+metres),s=legs[at]
  if((q.x-p.x)*Math.sin(p.yaw)-(q.z-p.z)*Math.cos(p.yaw)<0)return
  const width=max(0,s.road.r-margin),offset=max(-width,min(width,side))
  return {x:q.x-s.dz*offset,z:q.z+s.dx*offset,deck:s.road.bridge?s.road:null,
   yaw:Math.atan2(s.dx,-s.dz),s:s.road,dir:s.dx*s.road.dx+s.dz*s.road.dz>0?1:-1,side:offset}
 }
 return {mesh,plan,clear,draw,track,lead,get progress(){return progress}}
}
