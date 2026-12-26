import type { Packed } from './pack'

// Match the undisturbed motorway grade on either bank.
export const parkwayRise = 2

// The city export marks only the central 11 m of each span as a bridge.
// Move the four seams onto the banks of the cut without adding graph nodes
// or changing route IDs. The bridge worker, road grid and traffic all read
// the adjusted graph. Positions in the packed graph are decimetres.
export function fitParkway({meta,a}: Packed) {
  const spans: {id:number, x:number, z:number, dx:number, dz:number}[] = []
  let off=0
  for (let id=0; id<a.e_n.length; id++) {
    const start=off
    off+=2*a.e_n[id]
    if (meta.names[a.e_name[id]]!=='Presidio Parkway' || a.e_n[id]!==2) continue
    const x=(a.e_pts[start]+a.e_pts[start+2])/20, z=(a.e_pts[start+1]+a.e_pts[start+3])/20
    if (Math.hypot(x+3252,z+4024)>16) continue
    const dx=a.e_pts[start+2]-a.e_pts[start], dz=a.e_pts[start+3]-a.e_pts[start+1]
    const len=Math.hypot(dx,dz)
    if (len>100 && len<125) spans.push({id,x,z,dx:dx/len,dz:dz/len})
  }
  if (spans.length!==2) return []
  const moved=new Set<number>()
  for (const {id,x,z,dx,dz} of spans) for (const end of [0,1]) {
    const node=a.e_ab[2*id+end], u=end ? 17 : -17
    a.n_pos[2*node]=Math.round(10*(x+u*dx))
    a.n_pos[2*node+1]=Math.round(10*(z+u*dz))
    moved.add(node)
  }
  off=0
  for (let id=0; id<a.e_n.length; id++) {
    const count=2*a.e_n[id]
    for (let end=0; end<2; end++) {
      const node=a.e_ab[2*id+end]
      if (!moved.has(node)) continue
      const k=off+(end ? count-2 : 0)
      a.e_pts[k]=a.n_pos[2*node]
      a.e_pts[k+1]=a.n_pos[2*node+1]
    }
    off+=count
  }
  return spans.sort((a,b)=>a.x-b.x)
}
