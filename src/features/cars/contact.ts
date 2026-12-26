import type { Kind } from './kinds'
type Height = (x:number,z:number)=>number
interface Stance { y:number; pitch:number; roll:number }
const {min,max,abs,sqrt}=Math
const clamp=(x:number,m:number)=>min(m,max(-m,x))

// A road can twist between axles. Fit the two axle centres for pitch
// and both wheel pairs for roll. Resample at the projected wheelbase:
// the tyre contact points move inward when a vehicle pitches on a hill.
export function tyrePlane(out:Stance,k:Kind,x:number,z:number,s:number,c:number,ground:Height) {
  let fy=0, ly=0, y=0
  const F=k.front, R=k.rear, l=k.track
  for(let pass=0;pass<2;pass++){
    const fn=sqrt(1-fy*fy), up=ly/fn, across=sqrt(1-up*up)
    const lx=l*(c*across-s*fy*up),lz=l*(-s*across-c*fy*up)
    const fx=x+s*fn*F, fz=z+c*fn*F, rx=x+s*fn*R,rz=z+c*fn*R
    const a=ground(fx+lx,fz+lz),b=ground(fx-lx,fz-lz)
    const d=ground(rx+lx,rz+lz),e=ground(rx-lx,rz-lz)
    if(!Number.isFinite(a+b+d+e))return false
    fy=clamp((a+b-d-e)/(2*(F-R)),.51)
    ly=clamp((a+d-b-e)/(4*l),.36)
    // Let the suspension take the first 16 mm of diagonal mismatch.
    // Limit body movement over a sharp kerb or drainage grate.
    const twist=abs(a+e-b-d)*.25
    y=(a+b+d+e)*.25-fy*(F+R)*.5+min(.012,max(0,twist-.016))
  }
  const fn=sqrt(1-fy*fy)
  out.y=y
  out.pitch=fy/fn
  out.roll=ly/(fn*sqrt(fn*fn-ly*ly))
  return true
}

// Parked vehicles use the same travel limits as the city-fitting tool.
// Work in world Y at each projected contact, after body pitch and bank.
// Shared by parked cars in tile workers and traffic on the render thread.
export function wheelTravel(out:Float32Array,offset:number,k:Kind,x:number,y:number,z:number,
                            q:ArrayLike<number>,i:number,ground:Height,moving=false) {
  const u=q[i],v=q[i+1],w=q[i+2],s=q[i+3]
  const lx=1-2*(v*v+w*w),ly=2*(u*v+s*w),lz=2*(u*w-s*v)
  const fx=2*(u*w+s*v),fy=2*(v*w-s*u),fz=1-2*(u*u+v*v)
  let high=-Infinity,low=Infinity
  const adjustable=moving&&k.len<=9
  for(let j=0;j<4;j++){
    const f=j<2?k.front:k.rear,l=j%2===0?k.track:-k.track
    const h=ground(x+fx*f+lx*l,z+fz*f+lz*l)
    const lift=h-(y+fy*f+ly*l)
    if(!Number.isFinite(lift)){out.fill(0,offset,offset+4);return 0}
    if(!adjustable){out[offset+j]=clamp(lift,k.len>9?.17:.09);continue}
    high=max(high,lift);low=min(low,lift)
    out[offset+j]=lift
  }
  if(!adjustable)return 0
  // Opposite wheels can run out of travel at the same time on twisted
  // roads. Leave more droop than compression to keep tyres out of the
  // arches. Raise the chassis only when the higher diagonal needs room.
  const compression=min(.125,k.r*.34),droop=min(.18,k.r*.47)
  const shift=max(0,min(.035,high-compression,(high+low+droop-compression)*.5))
  for(let j=offset;j<offset+4;j++)out[j]=min(compression,max(-droop,out[j]-shift))
  return shift
}
