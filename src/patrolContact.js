// Contact solver for the 120 Hz pursuit step. Cars have their own velocities
// and are not part of the city's traffic colliders. Include the push bars.
import {sin,cos,abs,min,max,clamp} from './maths.js'
const length=2.7,width=1.09,inertia=(length*length+width*width)/3
const span=(f,g,x,z,l,w)=>l*abs(x*f+z*g)+w*abs(z*f-x*g)

// Separating axes of both oriented footprints. The normal points from a to b.
export function patrolContact(a,b){
 return footprintContact(a,b,length,width,length,width)
}
export function footprintContact(a,b,la,wa,lb,wb){
 const x=b.x-a.x,z=b.z-a.z
 if(x*x+z*z>34||abs(a.y-b.y)>2.15)return null
 const f=sin(a.yaw),g=-cos(a.yaw),h=sin(b.yaw),k=-cos(b.yaw)
 let depth=Infinity,nx,nz
 for(const [dx,dz] of [[f,g],[-g,f],[h,k],[-k,h]]){
  const along=x*dx+z*dz
  const overlap=span(f,g,dx,dz,la,wa)+span(h,k,dx,dz,lb,wb)-abs(along)
  if(overlap<=0)return null
  if(overlap<depth){
   depth=overlap
   const sign=along<0?-1:1
   nx=sign*dx;nz=sign*dz
  }
 }
 // Midpoint of the overlapping interval along the contact face. An
 // off-centre hit imparts yaw, a straight bumper tap does not.
 const ta=span(f,g,-nz,nx,la,wa),tb=span(h,k,-nz,nx,lb,wb),offset=z*nx-x*nz
 const tangent=(max(-ta,offset-tb)+min(ta,offset+tb))*.5
 return {nx,nz,depth,armA:-tangent,armB:offset-tangent}
}

function normalSpeed(a,nx,nz,arm){
 const f=sin(a.yaw),g=-cos(a.yaw)
 return a.v*(nx*f+nz*g)+a.side*(nz*f-nx*g)+arm*a.rate
}
function kick(a,nx,nz,arm,impulse){
 const f=sin(a.yaw),g=-cos(a.yaw)
 a.v+=impulse*(nx*f+nz*g)
 a.side+=impulse*(nz*f-nx*g)
 a.rate=clamp(a.rate+impulse*arm/inertia,-2.6,2.6)
 a.impact=max(a.impact,abs(impulse))
 a.plan=0
}

// The caller validates corrections against walls, water and deck boundaries.
// A parked roadblock is fixed. Wrecks can slide, but resist a light nudge.
export function resolvePatrols(units,move){
 for(let pass=0;pass<12;pass++){
  let changed=false
  for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++){
   const a=units[i],b=units[j]
   const ma=a.job==='roadblock'?0:a.wreck?.55:1,mb=b.job==='roadblock'?0:b.wreck?.55:1
   if(!(ma+mb))continue
   const c=patrolContact(a,b)
   if(!c)continue
   const {nx,nz,armA,armB}=c
   const d=c.depth+.004
   let da=ma*d/(ma+mb),db=d-da
   if(da&&!move(a,-nx*da,-nz*da)){da=0;db=mb?d:0}
   if(db&&!move(b,nx*db,nz*db)){db=0;if(ma&&move(a,-nx*(d-da),-nz*(d-da)))da=d}
   if(!da&&!db){
    // Side by side between two rails. Slip apart along the road instead.
    const u=mb?b:a,o=mb?a:b,f=sin(u.yaw),g=-cos(u.yaw)
    const k=((u.x-o.x)*f+(u.z-o.z)*g<0?-1:1)*min(d,.04)
    if(move(u,k*f,k*g))db=abs(k)
   }
   changed ||= da+db>0
   const closing=normalSpeed(a,nx,nz,armA)-normalSpeed(b,nx,nz,armB)
   if(closing<=0)continue
   const jn=closing*(closing>3?1.08:1)/(ma*(1+armA*armA/inertia)+mb*(1+armB*armB/inertia))
   if(ma)kick(a,nx,nz,armA,-ma*jn)
   if(mb)kick(b,nx,nz,armB, mb*jn)
  }
  if(!changed)break
 }
}
