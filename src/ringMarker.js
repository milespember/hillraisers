import {ringEdge} from './rings.js'

// Keep the centre of the bright stripe exactly on the scoring boundary.
// Sample the interior as well as the lip so a crowned junction can't hide it.
export function createRingMarker(T,paintHeight){
 const root=new T.Group(),steps=96,parts=[]
 const lime=0xddff30,teal=0x45ffda
 function band(profile,order,dash=false){
  const xyz=[],rgba=[],index=[],lift=[]
  for(let i=0;i<=steps;i++){
   const angle=i*2*Math.PI/steps
   for(const [r,y,a] of profile){
    xyz.push(r*Math.sin(angle),0,-r*Math.cos(angle))
    rgba.push(1,1,1,a);lift.push(y)
   }
   if(!i||dash&&i%3!==1)continue
   for(let j=1;j<profile.length;j++){
    const b=i*profile.length+j,a=b-profile.length
    index.push(a-1,b-1,b,a-1,b,a)
   }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  geo.setIndex(index)
  // Paint after opaque pavement and the route, but respect vehicles and walls.
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:T.DoubleSide,toneMapped:false})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false;mesh.renderOrder=order
  root.add(mesh);parts.push({mesh,lift})
  return mesh
 }
 // Two-sided illuminated pylons. Local X runs across the road.
 const success=new T.Group()
 const cube=new T.BoxGeometry(1,1,1)
 const material=(color,opacity=1)=>new T.MeshBasicMaterial({color,opacity,transparent:opacity<1,depthWrite:opacity===1,toneMapped:false})
 const trim=material(0x081726),white=material(0xfffff1),beam=material(lime),haze=material(lime,.2)
 const green=material(0x4dff90,.94)
 function box(group,mat,x,y,z,w,h,d){
  const mesh=new T.Mesh(cube,mat)
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);group.add(mesh)
  return mesh
 }
 function gateway(parent,flash){
  const group=new T.Group()
  parent.add(group)
  const posts=[-1,1].map(side=>{
   const post=new T.Group()
   group.add(post)
   if(flash){
    box(post,green,0,2.35,0,.78,4.7,.8)
   }else{
    box(post,trim,0,2,0,.48,4,.48)
    box(post,beam,0,2.18,0,.51,3.38,.51)
    box(post,white,0,2.22,0,.19,3.27,.53)
    box(post,haze,0,2.4,0,1,4.8,1)
    box(post,trim,0,.28,0,1,.56,1)
    for(const h of [.18,.45,3.9])box(post,beam,0,h,0,1.02,.11,1.02)
    for(const h of [1.35,2.12,2.89]){
     for(const dir of [-1,1])box(post,beam,-side*.55,h+dir*.15,0,.61,.17,.22).rotation.z=dir*side*.59
    }
   }
   return post
  })
  const stripe=box(group,flash?green:beam,0,0,0,1,.06,.35)
  return {group,place(dest){
   const {dx,dz,half}=dest.gate
   if(flash)group.position.set(dest.x,0,dest.z)
   group.rotation.y=-Math.atan2(dx,-dz)
   const heights=posts.map((post,i)=>{
    const x=i?half:-half
    const y=paintHeight({x:dest.x-x*dz,z:dest.z+x*dx})
    post.position.set(x,y,0)
    return y
   })
   stripe.position.y=(heights[0]+heights[1])/2+.09
   stripe.rotation.z=Math.atan2(heights[1]-heights[0],2*half)
   stripe.scale.x=Math.hypot(2*half,heights[1]-heights[0])
  }}
 }
 const gate=gateway(root,false),burst=gateway(success,true)
 const r=ringEdge
 const pool=band([...Array.from({length:8},(_,i)=>[i*1.45,.045,.12]),[r,.045,.33]],3)
 const wall=band([[r,.05,.72],[r,.55,.32],[r,1.8,0]],4)
 const outline=band([[r-.54,.05,.84],[r+.54,.05,.84]],5)
 outline.material.color.setHex(0x15271e)
 const rim=band([[r-.34,.06,1],[r+.34,.06,1]],6)
 const ticks=band([[r-1.17,.065,.95],[r-.68,.065,.95]],6,true)
 const progress=band([[r-.35,.07,1],[r+.35,.07,1]],7)
 progress.material.color.setHex(0x47ff96)
 // Staggered chevrons chase around the inside edge in the rider's direction.
 const arrows=Array.from({length:16},(_,i)=>{
  const a=i*Math.PI/8,g=new T.Group(),mat=material(0xffffff,.85)
  root.add(g)
  g.position.set((r-2)*Math.sin(a),0,-(r-2)*Math.cos(a))
  g.rotation.y=-a
  for(const side of [-1,1])box(g,mat,0,0,side*.29,1.05,.055,.23).rotation.y=side*.65
  return {g,mat}
 })
 const finishCircle=new T.Mesh(progress.geometry.clone(),green)
 finishCircle.renderOrder=8;finishCircle.frustumCulled=false
 success.add(finishCircle)
 let cleared=-Infinity
 function reset(){cleared=-Infinity;success.visible=false}
 reset()
 function clearStage(m,t){
  cleared=t
  burst.group.visible=!!m.gate;finishCircle.visible=!m.gate
  if(m.gate)burst.place(m)
  else{
   finishCircle.position.set(m.x,0,m.z)
   finishCircle.geometry.attributes.position.copyArray(progress.geometry.attributes.position.array)
   finishCircle.geometry.attributes.position.needsUpdate=true
  }
 }
 function flash(visible,t){
  const age=t-cleared
  success.visible=visible&&age>=0&&age<.85
  if(success.visible)green.opacity=Math.min(1,(.85-age)*2)
 }
 const canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=192
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const sign=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false,fog:false}))
 sign.renderOrder=8;sign.center.set(.5,0);root.add(sign)
 let currentLabel
 function label(text){
  if(text===currentLabel)return
  currentLabel=text
  ctx.clearRect(0,0,512,192)
  ctx.beginPath();ctx.roundRect(8,8,496,112,22)
  ctx.lineWidth=10;ctx.strokeStyle='#ddff30';ctx.fillStyle='#081727';ctx.fill();ctx.stroke()
  ctx.fillStyle='#ddff30';ctx.beginPath();ctx.moveTo(200,120);ctx.lineTo(256,180);ctx.lineTo(312,120);ctx.fill()
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='italic 76px Race, sans-serif'
  ctx.fillText(text,256,68,450);map.needsUpdate=true
 }
 function place(dest,pin){
  root.position.set(dest.x,0,dest.z)
  gate.group.visible=!!dest.gate&&!pin
  if(gate.group.visible)gate.place(dest)
  for(const {g} of arrows){
   g.visible=!pin&&!gate.group.visible
   if(g.visible)g.position.y=paintHeight({x:dest.x+g.position.x,z:dest.z+g.position.z})+.12
  }
  for(const {mesh,lift} of parts){
   mesh.visible=!gate.group.visible&&(!pin||mesh===rim||mesh===outline)
   if(!mesh.visible)continue
   const pos=mesh.geometry.attributes.position
   for(let i=0;i<pos.count;i++){
    const ground=paintHeight({x:dest.x+pos.getX(i),z:dest.z+pos.getZ(i),deck:dest.deck})
    pos.setY(i,ground+lift[i])
   }
   pos.needsUpdate=true
  }
  sign.visible=false
  sign.position.y=paintHeight(dest)+(dest.gate?4.7:2.2)
  rim.material.color.setHex(pin?0xff9f49:lime)
 }
 function draw(visible,m,d,t){
  root.visible=visible
  if(!visible||!m)return
  if(m.gate)haze.opacity=.18+.09*Math.sin(t*5)
  else{
   const dir=m.spinDir||1
   for(const part of [pool,wall,rim,ticks])part.material.color.setHex(m.inside?teal:lime)
   const n=6*Math.floor(steps*m.progress)
   progress.geometry.setDrawRange(dir<0?steps*6-n:0,n)
   arrows.forEach(({g,mat},i)=>{
    g.scale.x=dir
    mat.opacity=.32+.68*Math.max(0,Math.cos(i*Math.PI/4-dir*t*4))
   })
  }
  sign.visible=d>17&&!m.inside
  if(!sign.visible)return
  label(m.brief.name.toUpperCase())
  sign.material.opacity=Math.min(1,(d-17)/12)
  const width=Math.min(36,d*.235)
  sign.scale.set(width,width*canvas.height/canvas.width,1)
 }
 return {root,place,draw,success,clearStage,flash,reset}
}
