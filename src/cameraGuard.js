// Clearance is checked at the actual rendered eye, including roll, look-back,
// the detached rider and the interpolated path back to a safe remount.
const {sin,cos,abs,min,max,hypot}=Math
// Short acceleration ramps and constant speed in between. Give the eye
// time to clear roofs, with a bound so traffic cannot hold the view.
export function remountProgress(track,dt,pace){
 const delay=min(.58-track.delay,dt*(1-pace))
 track.delay+=delay
 const ramp=.14,t=track.time=min(track.time+(dt-delay),track.duration)
 const left=track.duration-t,span=track.duration-ramp
 return t<ramp?t*t/(2*ramp*span):left<ramp?1-left*left/(2*ramp*span):(t-ramp/2)/span
}

export function cameraGuard(world,sizes){
 const nearby=[],seen=new Set()
 let count=0,pad=.23,extra=0,lastView,landingTime=0,lastY=0,pace=1,lastX,lastZ
 function box(x,y,z,yaw,length,width,height,slope=0,bank=0,round=false){
  const b=nearby[count++]??={}
  b.x=x;b.y=y;b.z=z;b.length=length;b.width=width;b.height=height;b.round=round
  b.f=sin(yaw);b.g=cos(yaw);b.slope=slope;b.bank=bank
 }
 function prepare(p,camera,groups){
  // Enclose the entire near plane, including its outer corners on wide screens.
  pad=max(.23,camera.near*hypot(1,Math.tan(camera.fov*Math.PI/360)*hypot(1,camera.aspect))+.04)
  count=0;seen.clear()
  const eye=camera.position
  for(const o of world.moving){
   if((abs(o.x-p.x)>17||abs(o.z-p.z)>17)&&(abs(o.x-eye.x)>5||abs(o.z-eye.z)>5))continue
   const c=o.ref
   // Traffic uses +Z forward. Freeway vehicles live in the collision
   // grid but not the city traffic list. Use all segments of a bent bus.
   if(c?.len&&c.wide&&!c.flex){
    if(seen.has(c))continue
    seen.add(c)
    const h=c.high||sizes[c.k]?.high||(c.len>6?3.75:2.2)
    box(c.x,c.y??o.y??p.y,c.z,c.yaw,c.len*.5+.1,c.wide*.5+.09,h+.1,c.pitch,c.roll)
   }else{
    const tall=o.kind==='pole'||o.kind==='tree'||o.kind==='wall'
    box(o.x,o.y??c?.y??world.height(o.x,o.z),o.z,0,o.r,o.r,tall?Infinity:c?.flex?3.65:2.35,0,0,o.kind==='rail')
   }
  }
  // The patrol and crew solvers are separate from city traffic. Use the
  // interpolated visual transforms, including the grade across both axles.
  for(const group of groups)for(const a of group){
   if(!a.root.visible)continue
   const v=a.root.position,r=a.root.rotation
   if(abs(v.x-eye.x)>16||abs(v.z-eye.z)>16)continue
   const car=a.type==='cop'
   box(v.x,v.y,v.z,r.y,car?2.72:1.14,car?1.12:a.type==='atv'?.72:.5,
    car?2.14:1.95,-Math.tan(r.x),Math.tan(r.z))
  }
 }
 // Return the first safe height over a roof. Walls, trunks and street
 // furniture need a lateral correction instead of looking down from above.
 function obstruction(x,y,z,r=pad,apron=0,skin=.36){
  if(world.within(x,z,y))return Infinity
  const hit=world.collide(x,z,r,y,false).hit
  if(hit&&hit.kind!=='car')return Infinity
  let roof=-Infinity
  // Parked cars use rounded tyre colliders. Include mirrors and corners.
  if(hit||world.collide(x,z,r+skin,y,false).hit?.kind==='car'){
   const top=world.height(x,z)+2.28+r
   if(y<top)roof=top
  }
  for(let i=0;i<count;i++){
   const b=nearby[i],dx=x-b.x,dz=z-b.z
   const along=dx*b.f+dz*b.g,across=dx*b.g-dz*b.f
   // Bridge rail proxies are discs that follow the nearest point of the
   // rail. Their bounding square invents corners beside a diagonal rail.
   const edge=b.round ? max(0,hypot(dx,dz)-b.width-r) :
    max(0,abs(along)-b.length-r,abs(across)-b.width-r)
   if(edge>apron)continue
   const base=b.y+along*b.slope+across*b.bank,top=base+b.height+r
   if(y<=base-r-.15||y>=top)continue
   if(!edge)roof=max(roof,top)
   else if(Number.isFinite(top)){
    // Start clearing an approaching roof before it reaches the lens.
    const t=1-edge/apron
    roof=max(roof,y+(top-y)*t*t*(3-2*t))
   }
  }
  return roof
 }
 // Travel from the rider outwards. Short steps keep the eye from crossing
 // a thin fence even when it ends a frame in clear space on the far side.
 function shorten(p,c,skin){
  const dx=c.x-p.x,dz=c.z-p.z,n=max(1,Math.ceil(hypot(dx,dz)/.14))
  for(let i=0;i<=n;i++){
   const t=i/n
   if(obstruction(p.x+dx*t,c.y,p.z+dz*t,pad,0,skin)===-Infinity)continue
   if(!i)return
   let lo=(i-1)/n,hi=t
   for(let j=0;j<5;j++){
    const mid=(lo+hi)/2
    if(obstruction(p.x+dx*mid,c.y,p.z+dz*mid,pad,0,skin)===-Infinity)lo=mid
    else hi=mid
   }
   c.x=p.x+dx*lo;c.z=p.z+dz*lo
   return
  }
 }
 // During a remount the eye can cross an entire queue of stopped cars.
 // Scan along the actual interpolation path, so nearby traffic outside
 // that path cannot bounce the camera. Blend up before reaching the roof.
 function ahead(c,target){
  const dx=target.x-c.x,dz=target.z-c.z,len=hypot(dx,dz)
  let lift=0
  for(let d=.35;d<=min(11,len);d+=.35){
   const x=c.x+dx*d/len,z=c.z+dz*d/len,roof=obstruction(x,c.y,z)
   if(!Number.isFinite(roof))continue
   lift=max(lift,roof-c.y-.22*max(0,d-.4))
   // A short gap may not give the camera enough time to climb before
   // contact. Slow only the interpolation clock, never the bike or race.
   if(roof>lastY+.01){
    const climbTime=(roof-lastY)/6.3+max(0,.055-landingTime)
    pace=min(pace,max(0,d-.35)/(17*climbTime))
   }
  }
  return lift
 }
 // A wall correction can put the desired eye on the far side of a
 // bollard. Step around the obstruction during a fall, starting at the
 // previous rendered eye. Never apply a speed limit to normal riding.
 // Keep up with a rider who has already pulled away again.
 function slide(c,dt,pull=0){
  const dx=c.x-lastX,dz=c.z-lastZ,len=hypot(dx,dz),step=min(len,max(19,pull*1.5+6)*dt)
  if(!(len>.22||len>step))return
  const count=Math.ceil(step/.22),yaw=Math.atan2(dz,dx)
  paths:for(let i=0;i<=8;i++){
   const angle=yaw+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8
   const ux=cos(angle)*step/count,uz=sin(angle)*step/count
   for(let n=1;n<=count;n++){
    if(obstruction(lastX+ux*n,c.y,lastZ+uz*n)===Infinity)continue paths
   }
   c.x=lastX+ux*count;c.z=lastZ+uz*count
   return
  }
 }
 // A car's side is as good as a wall until the eye is above the roof. Stop
 // at the paint and climb, instead of appearing on top of it in one frame.
 function clamber(c,climb){
  const y=max(c.y,lastY+climb),dx=c.x-lastX,dz=c.z-lastZ,n=max(1,Math.ceil(hypot(dx,dz)/.06))
  if(obstruction(lastX,y,lastZ)!==-Infinity)return null
  let i=0
  while(i<n&&obstruction(lastX+dx*(i+1)/n,y,lastZ+dz*(i+1)/n)===-Infinity)i++
  c.x=lastX+dx*i/n;c.z=lastZ+dz*i/n
  return y-c.y
 }
 function protect(p,camera,view,transition,dt,landing){
  const c=camera.position
  const follow=transition&&dt>0&&lastView===view
  if(lastView!==view||!dt)extra=0
  lastView=view
  const helmet=view===1||view==='rear'
  // The bike may brush past a parked car with 34 cm to spare. Seen from the
  // helmet that must stay clear air, or the eye pops up onto the roof.
  const skin=helmet ? .1 : .36
  // A leaning helmet should tuck toward the centre of the bike, never
  // jump onto the roof of a passing car. Do not move the physics body.
  if(helmet&&!transition)shorten(p,c,skin)
  let roof=obstruction(c.x,c.y,c.z,pad,helmet?0:1.8,skin)
  if(roof===Infinity){
   // During a fall the camera may be on the other side of a corner.
   // Walk back from the eye toward the bike to the nearest clear point.
   const dx=p.x-c.x,dz=p.z-c.z,n=max(1,Math.ceil(hypot(dx,dz)/.12))
   for(let i=1;i<=n;i++){
    const x=c.x+dx*i/n,z=c.z+dz*i/n
    roof=obstruction(x,c.y,z)
    if(roof!==Infinity){c.x=x;c.z=z;break}
   }
   if(roof===Infinity){
    const free=world.collide(c.x,c.z,pad+.02,c.y,false)
    c.x=free.x;c.z=free.z
    roof=obstruction(c.x,c.y,c.z)
   }
  }
  if(follow){
   slide(c,dt,abs(p.v||0))
   roof=obstruction(c.x,c.y,c.z,pad,helmet?0:1.8,skin)
  }
  let held=null
  const climb=dt*7
  if(follow&&Number.isFinite(roof)&&roof>max(c.y+extra,lastY)+climb&&hypot(c.x-lastX,c.z-lastZ)<2){
   held=clamber(c,climb)
   if(held!=null)roof=-Infinity
  }
  lastX=c.x;lastZ=c.z
  const ground=world.height(c.x,c.z)
  const lift=max(0,held||0,ground+pad-c.y,Number.isFinite(roof)?roof-c.y:0)
  // Limit the rise and descent of the preview, but always keep the
  // actual near plane clear if a moving vehicle cuts across the camera.
  // Match the acceleration ramp at the start of the remount. Account
  // for the rise of the base camera itself on a steep road.
  const up=dt*6.9*min(1,(landingTime+dt*.5)/.11)
  pace=1
  const preview=landing&&dt?min(ahead(c,landing),lastY+up-c.y):0
  landingTime=landing?landingTime+dt:0
  extra=max(lift,preview,extra-dt*5.6,extra*Math.exp(-9*dt))
  lastY=c.y+extra
  if(extra>.001){
   c.y+=extra
   if(!helmet&&!transition)camera.rotateX(-Math.atan2(extra,hypot(p.x-c.x,p.z-c.z)+3.7))
  }
 }
 // In external views keep the rendered helmet on the same side of a
 // solid as the tyres. The bike and rider roll together about the contact
 // patch. Steering, suspension, score and the simulated lean are unchanged.
 function tuck(bike,helmet,head){
  const lean=bike.rotation.z
  if(abs(lean)<.08)return
  const free=angle=>{
   bike.rotation.z=angle
   helmet.updateWorldMatrix(true,false)
   // This probe updates only the helmet's ancestors and clears the
   // bike's dirty flag. With core/still, the scene would then skip the
   // other branches. Propagate the final pose on the normal scene pass.
   bike.matrixWorldNeedsUpdate=true
   head.set(0,1.66,-.14).applyMatrix4(helmet.matrixWorld)
   return obstruction(head.x,head.y,head.z,.26)===-Infinity
  }
  if(free(lean))return
  if(!free(0)){bike.rotation.z=lean;return}
  let lo=0,hi=lean
  for(let i=0;i<6;i++){
   const mid=(lo+hi)/2
   if(free(mid))lo=mid
   else hi=mid
  }
  bike.rotation.z=lo
 }
 return {prepare,protect,tuck,get pace(){return pace},
  // The fall starts at the rendered eye, which already includes the lift.
  // Recheck clearance there without adding the previous lift a second time.
  beginFall(){extra=0;landingTime=0;pace=1},
  // Metres the drawn eye still trails the place it is making for.
  behind:c=>lastX===undefined?0:hypot(c.x-lastX,c.z-lastZ)}
}
